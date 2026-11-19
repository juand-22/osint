import { useCallback, useEffect, useRef, useState } from 'react'
import {
  fetchPersonaImage,
  PersonaImageNotFoundError,
  UnauthorizedError,
} from '../api'

export function useLazyPersonaImage(
  cedula: string | null,
  token: string | null,
  requestKey: string,
  onUnauthorized: () => void,
  fetchPhoto: typeof fetchPersonaImage = fetchPersonaImage,
) {
  const identity = `${requestKey}:${cedula ?? ''}`
  const [result, setResult] = useState<{
    identity: string
    url: string
  } | null>(null)
  const [loadingIdentity, setLoadingIdentity] = useState<string | null>(null)
  const [unavailableIdentity, setUnavailableIdentity] = useState<string | null>(
    null,
  )
  const [errorResult, setErrorResult] = useState<{
    identity: string
    message: string
  } | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const objectURLRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      controllerRef.current?.abort()
      controllerRef.current = null
      if (objectURLRef.current) {
        URL.revokeObjectURL(objectURLRef.current)
        objectURLRef.current = null
      }
      setResult((previous) =>
        previous?.identity === identity ? null : previous,
      )
      setLoadingIdentity((previous) =>
        previous === identity ? null : previous,
      )
    }
  }, [identity])

  const showPhoto = useCallback(async (force = false) => {
    if (
      !cedula ||
      unavailableIdentity === identity ||
      (!force && result?.identity === identity)
    ) {
      return
    }
    if (controllerRef.current && !controllerRef.current.signal.aborted) return

    if (force && objectURLRef.current) {
      URL.revokeObjectURL(objectURLRef.current)
      objectURLRef.current = null
      setResult((previous) =>
        previous?.identity === identity ? null : previous,
      )
    }

    const controller = new AbortController()
    controllerRef.current = controller
    setLoadingIdentity(identity)
    setErrorResult((previous) => previous?.identity === identity ? null : previous)

    try {
      const image = await fetchPhoto(cedula, token, controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(image)
      objectURLRef.current = url
      setResult({ identity, url })
    } catch (cause: unknown) {
      if (controller.signal.aborted) return
      if (cause instanceof PersonaImageNotFoundError) {
        setUnavailableIdentity(identity)
      } else if (cause instanceof UnauthorizedError) {
        onUnauthorized()
      } else {
        setErrorResult({
          identity,
          message: cause instanceof Error ? cause.message : 'No se pudo cargar la foto.',
        })
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setLoadingIdentity(null)
      }
    }
  }, [
    cedula,
    fetchPhoto,
    identity,
    onUnauthorized,
    result?.identity,
    token,
    unavailableIdentity,
  ])

  return {
    imageURL: result?.identity === identity ? result.url : null,
    isLoading: loadingIdentity === identity,
    canShow: Boolean(cedula) && unavailableIdentity !== identity,
    unavailable: unavailableIdentity === identity,
    error: errorResult?.identity === identity ? errorResult.message : null,
    showPhoto,
  }
}
