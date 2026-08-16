import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { APP_NAME } from '../lib/appConfig'
import { hasRegisteredUsers } from '../lib/authStorage'

type AuthMode = 'login' | 'register' | 'reset'

function getInitialMode(): AuthMode {
  if (typeof window === 'undefined') return 'login'
  if (window.location.hash === '#register') return 'register'
  if (window.location.hash === '#reset') return 'reset'
  if (window.location.hash === '#login') return 'login'
  return hasRegisteredUsers() ? 'login' : 'register'
}

function modeToHash(mode: AuthMode): string {
  if (mode === 'register') return '#register'
  if (mode === 'reset') return '#reset'
  return '#login'
}

export default function AuthPage() {
  const { login, register, resetPassword, isLoading } = useAuth()
  const [mode, setMode] = useState<AuthMode>(getInitialMode)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const syncModeFromHash = () => {
      if (window.location.hash === '#register') setMode('register')
      else if (window.location.hash === '#reset') setMode('reset')
      else if (window.location.hash === '#login') setMode('login')
    }
    window.addEventListener('hashchange', syncModeFromHash)
    return () => window.removeEventListener('hashchange', syncModeFromHash)
  }, [])

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError('')
    setSuccess('')
    setPassword('')
    setConfirmPassword('')
    window.location.hash = modeToHash(next)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if ((mode === 'register' || mode === 'reset') && password !== confirmPassword) {
      setError('Пароли не совпадают')
      return
    }

    try {
      if (mode === 'login') {
        await login(email, password)
      } else if (mode === 'register') {
        await register(email, name, password)
      } else {
        await resetPassword(email, name, password)
        setSuccess('Пароль успешно изменён. Вы вошли в систему.')
      }
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const showTabs = mode !== 'reset'

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-md px-4 py-4">
          <h1 className="text-xl font-bold text-[#0f172a]">{APP_NAME}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {mode === 'reset'
              ? 'Восстановление доступа к учётной записи'
              : 'Вход и регистрация для доступа к системе'}
          </p>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          {!hasRegisteredUsers() && mode === 'register' && (
            <p className="mb-4 rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800 border border-blue-100">
              Это первый запуск. Создайте учётную запись, чтобы войти в систему.
            </p>
          )}

          {mode === 'reset' && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 border border-amber-100">
              Укажите email и имя из регистрации, затем задайте новый пароль.
            </p>
          )}

          {showTabs && (
            <div className="flex rounded-md bg-gray-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                  mode === 'login'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Вход
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
                  mode === 'register'
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Регистрация
              </button>
            </div>
          )}

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-4 text-sm text-blue-600 hover:text-blue-800 underline"
            >
              ← Вернуться ко входу
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'reset') && (
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                  Имя
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="Иван Иванов"
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="user@company.ru"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                {mode === 'reset' ? 'Новый пароль' : 'Пароль'}
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="Минимум 6 символов"
              />
            </div>

            {(mode === 'register' || mode === 'reset') && (
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Подтверждение пароля
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            )}

            {error && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 border border-red-100">
                {error}
              </p>
            )}

            {success && (
              <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700 border border-green-100">
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-md bg-[#0f172a] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1e293b] transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading
                ? 'Подождите…'
                : mode === 'login'
                  ? 'Войти'
                  : mode === 'register'
                    ? 'Зарегистрироваться'
                    : 'Сохранить новый пароль'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-4 space-y-2 text-center text-sm text-gray-600">
              <p>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="font-medium text-blue-600 hover:text-blue-800 underline"
                >
                  Забыли пароль?
                </button>
              </p>
              <p>
                Нет аккаунта?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-medium text-blue-600 hover:text-blue-800 underline"
                >
                  Зарегистрироваться
                </button>
              </p>
            </div>
          )}

          {mode === 'register' && (
            <p className="mt-4 text-center text-sm text-gray-600">
              Уже есть аккаунт?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-blue-600 hover:text-blue-800 underline"
              >
                Войти
              </button>
            </p>
          )}
        </div>
      </main>

      <footer className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
        {APP_NAME}. Учётные записи хранятся локально в браузере.
      </footer>
    </div>
  )
}
