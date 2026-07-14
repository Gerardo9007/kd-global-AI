import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface User {
  user_id: string
  employee_no: string
  name: string
  roles: string[]
}

interface AuthStore {
  user: User | null
  accessToken: string | null
  login: (token: string, user: User) => void
  logout: () => void
  hasRole: (role: string) => boolean
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      login: (token, user) => {
        if (typeof window !== 'undefined') sessionStorage.setItem('access_token', token)
        set({ user, accessToken: token })
      },
      logout: () => {
        if (typeof window !== 'undefined') sessionStorage.removeItem('access_token')
        set({ user: null, accessToken: null })
      },
      hasRole: (role) => get().user?.roles.includes(role) ?? false,
    }),
    { name: 'mes-auth', partialize: (s) => ({ user: s.user }) }
  )
)
