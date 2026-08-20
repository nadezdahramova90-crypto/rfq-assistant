import { isDatabaseConnectionError } from './dbErrors.js'

const RETRY_DELAYS_MS = [500, 1000, 2000, 3000, 5000]
const DEFAULT_MAX_ATTEMPTS = 10

export async function withStartupRetry<T>(
  label: string,
  fn: () => Promise<T>,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      if (!isDatabaseConnectionError(err) || attempt === maxAttempts) {
        throw err
      }
      const delay = RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)]
      console.warn(`${label}: database unavailable (attempt ${attempt}/${maxAttempts}), retry in ${delay}ms`)
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  throw new Error(`${label}: startup retry exhausted`)
}
