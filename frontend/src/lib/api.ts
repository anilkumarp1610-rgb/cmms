const API_BASE = 'http://localhost:5000'

export function getToken() {
  return localStorage.getItem('cmms-token')
}

export function setToken(token: string) {
  localStorage.setItem('cmms-token', token)
}

export function clearSession() {
  localStorage.removeItem('cmms-token')
  localStorage.removeItem('cmms-auth')
}

export async function apiFetch(path: string, options: RequestInit = {}) {
  const token = getToken()
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers })

  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    clearSession()
    window.location.href = '/login'
  }

  return response
}
