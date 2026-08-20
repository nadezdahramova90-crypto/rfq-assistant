import { AppProvider, useSystemStatus } from './lib/store'
import { AuthProvider, useAuth } from './lib/auth'
import { APP_NAME } from './lib/appConfig'
import FileUpload from './components/FileUpload'
import ParametersPanel from './components/ParametersPanel'
import SuppliersList from './components/SuppliersList'
import EmailSection from './components/EmailSection'
import LogPanel from './components/LogPanel'
import AuthPage from './components/AuthPage'
import { useApp } from './lib/store'

function Header() {
  const status = useSystemStatus()
  const { user, logout } = useAuth()
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <h1 className="text-xl font-bold text-[#0f172a]">{APP_NAME}</h1>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm">{status.color}</span>
            <span className="text-xs text-gray-500">{status.text}</span>
          </div>
          {user && (
            <div className="flex items-center gap-3 border-l border-gray-200 pl-4">
              <span className="text-xs text-gray-600">
                {user.name} ({user.email})
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Выйти
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

function NewRequestButton() {
  const { params, resetRfq } = useApp()
  if (!params) return null
  return (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={resetRfq}
        className="rounded-md border border-gray-300 bg-white px-6 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition shadow-sm"
      >
        🔄 Новый запрос
      </button>
    </div>
  )
}

function MainApp() {
  const { user, isInitializing } = useAuth()
  if (isInitializing) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-500">
        Загрузка…
      </div>
    )
  }
  if (!user) return <AuthPage />

  return (
    <AppProvider>
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
          <FileUpload />
          <ParametersPanel />
          <SuppliersList />
          <EmailSection />
          <NewRequestButton />
          <LogPanel />
        </main>
        <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
          {APP_NAME}. Матрица и логи RFQ — на сервере; параметры текущего запроса — в сессии браузера.
        </footer>
      </div>
    </AppProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  )
}