import { createContext } from 'react'

export type AuthContextValue = {
  token: string | null
  profileName: string | null
  profileUsername: string | null
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
