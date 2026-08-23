# Dokploy deploy — development environment (branch: dev)
# Requires: DOKPLOY_API_KEY in env (never commit secrets)
param(
  [string]$Domain = $(if ($env:DOKPLOY_DOMAIN) { $env:DOKPLOY_DOMAIN } else { 'dev-purchasing.dokploy.gcexp.ru' }),
  [string]$Branch = $(if ($env:DOKPLOY_BRANCH) { $env:DOKPLOY_BRANCH } else { 'dev' }),
  [string]$ComposeName = 'purchasing-dev',
  [string]$EnvironmentName = 'development',
  [string]$GitOwner = 'nadezdahramova90-crypto',
  [string]$GitRepository = 'rfq-assistant',
  [string]$ComposePath = 'docker-compose.yml'
)

$ErrorActionPreference = 'Stop'
$Base = 'https://dokploy.gcexp.ru/api'
$Key = $env:DOKPLOY_API_KEY
if (-not $Key) { throw 'DOKPLOY_API_KEY is not set' }

$OutDir = Join-Path $PSScriptRoot 'dokploy-deploy-dev-out'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Invoke-Dokploy {
  param(
    [string]$Method = 'GET',
    [Parameter(Mandatory)][string]$Path,
    [object]$Body = $null,
    [string]$OutFile = $null
  )
  $uri = if ($Path.StartsWith('http')) { $Path } else { "$Base$Path" }
  $tmp = Join-Path $env:TEMP ("dokploy-" + [guid]::NewGuid().ToString() + ".json")
  $args = @('-sS', '-m', '60', '-w', '%{http_code}', '-H', "x-api-key: $Key", '-H', 'accept: application/json', '-o', $tmp)
  if ($Method -ne 'GET') { $args += '-X'; $args += $Method }
  $bodyFile = $null
  if ($null -ne $Body) {
    $json = if ($Body -is [string]) { $Body } else { $Body | ConvertTo-Json -Depth 20 -Compress }
    $bodyFile = Join-Path $env:TEMP ("dokploy-body-" + [guid]::NewGuid().ToString() + ".json")
    [System.IO.File]::WriteAllText($bodyFile, $json, [System.Text.UTF8Encoding]::new($false))
    $args += '-H'; $args += 'Content-Type: application/json'
    $args += '--data-binary'; $args += "@$bodyFile"
  }
  $args += $uri
  $code = & curl.exe @args
  if ($OutFile) { Copy-Item $tmp $OutFile -Force }
  $raw = Get-Content -Raw -Path $tmp -ErrorAction SilentlyContinue
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  if ($bodyFile) { Remove-Item $bodyFile -Force -ErrorAction SilentlyContinue }
  return [pscustomobject]@{ StatusCode = [int]$code; Body = $raw }
}

Write-Host "=== Dev deploy: domain=$Domain branch=$Branch env=$EnvironmentName ==="

Write-Host '=== github.githubProviders ==='
$ghProviders = Invoke-Dokploy -Path '/github.githubProviders' -OutFile (Join-Path $OutDir '01-github-providers.json')
Write-Host "HTTP $($ghProviders.StatusCode)"
if ($ghProviders.StatusCode -ne 200) { throw "github.githubProviders failed: $($ghProviders.Body)" }
$githubId = $null
$providers = $ghProviders.Body | ConvertFrom-Json
foreach ($p in @($providers)) {
  if ($p.githubId) { $githubId = $p.githubId; break }
  if ($p.id) { $githubId = $p.id; break }
}
if (-not $githubId) { throw "No GitHub provider configured in Dokploy. Connect GitHub in Dokploy UI first." }
Write-Host "githubId=$githubId"

Write-Host '=== project.all ==='
$projects = Invoke-Dokploy -Path '/project.all' -OutFile (Join-Path $OutDir '02-projects.json')
Write-Host "HTTP $($projects.StatusCode)"
if ($projects.StatusCode -ne 200) { throw "project.all failed: $($projects.Body)" }
$projData = $projects.Body | ConvertFrom-Json

$projectId = $null
$envId = $null
$existingCompose = $null

foreach ($p in @($projData)) {
  $isPurchasing = $p.name -match 'purchasing|rfq|azpp|pcb'
  if ($isPurchasing -or -not $projectId) {
    $projectId = $p.projectId
  }
  $envs = @()
  if ($p.environments) { $envs = @($p.environments) }
  foreach ($e in $envs) {
    if ($e.name -eq $EnvironmentName) {
      $envId = $e.environmentId
      $projectId = $p.projectId
    }
    if ($e.compose) {
      foreach ($c in @($e.compose)) {
        if ($c.name -eq $ComposeName) { $existingCompose = $c }
        if ($c.domains) {
          foreach ($d in @($c.domains)) {
            if ($d.host -eq $Domain) { $existingCompose = $c }
          }
        }
      }
    }
  }
}

if (-not $projectId) {
  Write-Host '=== project.create ==='
  $createProj = Invoke-Dokploy -Method POST -Path '/project.create' -Body @{
    name = 'purchasing'
    description = 'RFQ assistant / PCB procurement'
  } -OutFile (Join-Path $OutDir '03-project-create.json')
  Write-Host "HTTP $($createProj.StatusCode)"
  if ($createProj.StatusCode -ne 200) { throw "project.create failed: $($createProj.Body)" }
  $created = $createProj.Body | ConvertFrom-Json
  $projectId = $created.projectId
  if (-not $envId) { $envId = $created.environmentId }
}

if (-not $envId) {
  Write-Host "=== environment.create ($EnvironmentName) ==="
  $createEnv = Invoke-Dokploy -Method POST -Path '/environment.create' -Body @{
    name = $EnvironmentName
    description = 'Development — builds from dev branch'
    projectId = $projectId
  } -OutFile (Join-Path $OutDir '04-environment-create.json')
  Write-Host "HTTP $($createEnv.StatusCode)"
  if ($createEnv.StatusCode -ne 200) { throw "environment.create failed: $($createEnv.Body)" }
  $envCreated = $createEnv.Body | ConvertFrom-Json
  $envId = $envCreated.environmentId
  if (-not $envId -and $envCreated.id) { $envId = $envCreated.id }
}

if (-not $envId) { throw 'Could not resolve environmentId. See out files.' }
Write-Host "projectId=$projectId environmentId=$envId"

$pgPass = -join ((48..57 + 65..90 + 97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
$envBlock = @"
POSTGRES_USER=azpp
POSTGRES_PASSWORD=$pgPass
POSTGRES_DB=azpp
DATABASE_URL=postgresql://azpp:$pgPass@postgres:5432/azpp
CORS_ORIGIN=https://$Domain
NODE_ENV=production
"@

$composeId = if ($existingCompose) { $existingCompose.composeId } else { $null }

if (-not $composeId) {
  Write-Host '=== compose.create ==='
  $create = Invoke-Dokploy -Method POST -Path '/compose.create' -Body @{
    name = $ComposeName
    environmentId = $envId
    composeType = 'docker-compose'
    appName = $ComposeName
  } -OutFile (Join-Path $OutDir '05-compose-create.json')
  Write-Host "HTTP $($create.StatusCode)"
  if ($create.StatusCode -ne 200) { throw "compose.create failed: $($create.Body)" }
  $createdCompose = $create.Body | ConvertFrom-Json
  $composeId = $createdCompose.composeId
  if (-not $composeId) { throw "No composeId in create response: $($create.Body)" }
}

Write-Host "composeId=$composeId"

Write-Host '=== compose.update (github + branch dev) ==='
$update = Invoke-Dokploy -Method POST -Path '/compose.update' -Body @{
  composeId = $composeId
  name = $ComposeName
  sourceType = 'github'
  composeType = 'docker-compose'
  githubId = $githubId
  owner = $GitOwner
  repository = $GitRepository
  branch = $Branch
  composePath = $ComposePath
  env = $envBlock
  isolatedDeployment = $true
  autoDeploy = $true
} -OutFile (Join-Path $OutDir '06-compose-update.json')
Write-Host "HTTP $($update.StatusCode)"
if ($update.StatusCode -ne 200) {
  Write-Host $update.Body
  throw 'compose.update failed'
}

Write-Host '=== compose.saveEnvironment ==='
$saveEnv = Invoke-Dokploy -Method POST -Path '/compose.saveEnvironment' -Body @{
  composeId = $composeId
  env = $envBlock
} -OutFile (Join-Path $OutDir '07-save-env.json')
Write-Host "HTTP $($saveEnv.StatusCode)"

Write-Host '=== domain.byComposeId ==='
$domList = Invoke-Dokploy -Path "/domain.byComposeId?composeId=$composeId" -OutFile (Join-Path $OutDir '08-domains.json')
Write-Host "HTTP $($domList.StatusCode)"
$hasDomain = $false
if ($domList.StatusCode -eq 200 -and $domList.Body) {
  try {
    foreach ($d in @($domList.Body | ConvertFrom-Json)) {
      if ($d.host -eq $Domain) { $hasDomain = $true }
    }
  } catch {}
}

if (-not $hasDomain) {
  Write-Host '=== domain.create ==='
  $domCreate = Invoke-Dokploy -Method POST -Path '/domain.create' -Body @{
    host = $Domain
    path = '/'
    port = 80
    https = $true
    certificateType = 'letsencrypt'
    domainType = 'compose'
    composeId = $composeId
    serviceName = 'app'
  } -OutFile (Join-Path $OutDir '09-domain-create.json')
  Write-Host "HTTP $($domCreate.StatusCode)"
  Write-Host ($domCreate.Body.Substring(0, [Math]::Min(800, $domCreate.Body.Length)))
}

Write-Host '=== compose.deploy ==='
$deploy = Invoke-Dokploy -Method POST -Path '/compose.deploy' -Body @{
  composeId = $composeId
} -OutFile (Join-Path $OutDir '10-deploy.json')
Write-Host "HTTP $($deploy.StatusCode)"
Write-Host ($deploy.Body.Substring(0, [Math]::Min(800, $deploy.Body.Length)))

Start-Sleep -Seconds 15
Write-Host '=== compose.one (status) ==='
$one = Invoke-Dokploy -Path "/compose.one?composeId=$composeId" -OutFile (Join-Path $OutDir '11-compose-one.json')
Write-Host "HTTP $($one.StatusCode)"
$status = $null
try {
  $oneObj = $one.Body | ConvertFrom-Json
  $status = $oneObj.composeStatus
  Write-Host "composeStatus=$status"
} catch {
  Write-Host $one.Body.Substring(0, [Math]::Min(1000, $one.Body.Length))
}

for ($i = 0; $i -lt 12; $i++) {
  if ($status -in @('done', 'error', 'idle')) { break }
  Start-Sleep -Seconds 15
  $one = Invoke-Dokploy -Path "/compose.one?composeId=$composeId" -OutFile (Join-Path $OutDir '11-compose-one.json')
  try {
    $oneObj = $one.Body | ConvertFrom-Json
    $status = $oneObj.composeStatus
    Write-Host "poll composeStatus=$status"
  } catch { break }
}

Write-Host '=== HTTPS health ==='
try {
  $health = & curl.exe -sS -m 30 -w "`nHTTP=%{http_code}" "https://$Domain/api/health"
  $health | Set-Content (Join-Path $OutDir '12-health.txt')
  Write-Host $health
} catch {
  Write-Host "health check failed: $_"
}

[pscustomobject]@{
  composeId = $composeId
  environmentId = $envId
  projectId = $projectId
  domain = $Domain
  branch = $Branch
  composeStatus = $status
  postgresPasswordSavedInDokployEnv = $true
} | ConvertTo-Json | Set-Content (Join-Path $OutDir '99-result.json') -Encoding utf8

Write-Host 'DONE'
Write-Host "Artifacts: $OutDir"
Write-Host "URL: https://$Domain"
