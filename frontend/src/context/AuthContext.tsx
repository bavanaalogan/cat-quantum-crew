import { createContext, useContext, useState, type ReactNode } from 'react'
import { api, TOKEN_KEY } from '../api/client'
import type { LoginResponse, Role } from '../api/types'

const USER_KEY = 'rental_tracker_user'

interface AuthUser {
  role: Role
  full_name: string
  operator_id: string | null
  username: string
}

interface AuthContextValue {
  user: AuthUser | null
  login: (username: string, password: string) => Promise<AuthUser>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function loadUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY)
  return raw ? JSON.parse(raw) : null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadUser())

  async function login(username: string, password: string) {
    const { data } = await api.post<LoginResponse>('/api/auth/login', { username, password })
    localStorage.setItem(TOKEN_KEY, data.access_token)
    const authUser: AuthUser = {
      role: data.role,
      full_name: data.full_name,
      operator_id: data.operator_id,
      username,
    }
    localStorage.setItem(USER_KEY, JSON.stringify(authUser))
    setUser(authUser)
    return authUser
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
