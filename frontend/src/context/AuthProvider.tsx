import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  clearAuthToken,
  fetchAuthProfile,
  readAuthProfileName,
  readAuthProfileUsername,
  readAuthToken,
  storeAuthProfileName,
  storeAuthProfileUsername,
  UnauthorizedError,
} from '../api'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readAuthToken)
  const [profileName, setProfileName] = useState<string | null>(
    readAuthProfileName,
  )
  const [profileUsername, setProfileUsername] = useState<string | null>(
    readAuthProfileUsername,
  )

  const signOut = useCallback(() => {
    clearAuthToken()
    setToken(null)
    setProfileName(null)
    setProfileUsername(null)
  }, [])

  useEffect(() => {
    if (!token || (profileName && profileUsername)) return

    const controller = new AbortController()
    let active = true

    fetchAuthProfile(token, controller.signal)
      .then((user) => {
        if (!active) return
        const name = user.name.trim() || user.username
        storeAuthProfileName(name)
        storeAuthProfileUsername(user.username)
        setProfileName(name)
        setProfileUsername(user.username)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof UnauthorizedError) {
          signOut()
          return
        }
        console.error('No se pudo recuperar el nombre del perfil:', cause)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [token, profileName, profileUsername, signOut])

  const value = useMemo(
    () => ({ token, profileName, profileUsername, signOut }),
    [token, profileName, profileUsername, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
