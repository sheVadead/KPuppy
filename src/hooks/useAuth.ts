import { useState, useEffect, useCallback } from 'preact/hooks'
import { ApiError, requestDeviceCode, pollForToken, registerDevice, DeviceCodeResponse } from '../api/kinopub'
import { saveTokens, clearTokens, isAuthenticated as checkAuth } from '../storage'

export interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  userCode: string | null
  verificationUri: string | null
  error: string | null
}

export interface UseAuthResult extends AuthState {
  startAuth: () => void
  logout: () => void
}

export function useAuth(): UseAuthResult {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: checkAuth(),
    isLoading: false,
    userCode: null,
    verificationUri: null,
    error: null
  })

  const [deviceCode, setDeviceCode] = useState<DeviceCodeResponse | null>(null)
  const [pollInterval, setPollInterval] = useState<number | null>(null)

  const startAuth = useCallback(async () => {
    setDeviceCode(null)
    setPollInterval(null)
    setState(prev => ({ ...prev, isLoading: true, error: null, userCode: null, verificationUri: null }))

    try {
      const response = await requestDeviceCode()
      setDeviceCode(response)
      setPollInterval(response.interval * 1000)
      setState(prev => ({
        ...prev,
        isLoading: false,
        userCode: response.userCode,
        verificationUri: response.verificationUri
      }))
    } catch (err) {
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to start authentication'
      }))
    }
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setDeviceCode(null)
    setPollInterval(null)
    setState({
      isAuthenticated: false,
      isLoading: false,
      userCode: null,
      verificationUri: null,
      error: null
    })
  }, [])

  useEffect(() => {
    if (!deviceCode || !pollInterval || state.isAuthenticated) {
      return
    }

    let active = true
    let polling = false
    const fail = (error: string) => {
      setState(prev => ({ ...prev, error, userCode: null, verificationUri: null }))
      setDeviceCode(null)
      setPollInterval(null)
    }

    const intervalId = setInterval(async () => {
      if (polling) return
      polling = true
      try {
        const result = await pollForToken(deviceCode.code)
        if (active && result) {
          saveTokens({
            access: result.accessToken,
            refresh: result.refreshToken,
            expiresAt: Date.now() + result.expiresIn * 1000
          })
          registerDevice().catch(err => {
            if (import.meta.env.DEV) console.error('registerDevice failed:', err)
          })
          setDeviceCode(null)
          setPollInterval(null)
          setState(prev => ({
            ...prev,
            isAuthenticated: true,
            userCode: null,
            verificationUri: null
          }))
        }
      } catch (err) {
        // A dropped connection or a server hiccup must not void a valid code.
        if (active && err instanceof ApiError && err.status < 500) fail(err.message)
      } finally {
        polling = false
      }
    }, pollInterval)

    const expiryId = deviceCode.expiresIn > 0
      ? setTimeout(() => fail('expired_token'), deviceCode.expiresIn * 1000)
      : undefined

    return () => {
      active = false
      clearInterval(intervalId)
      clearTimeout(expiryId)
    }
  }, [deviceCode, pollInterval, state.isAuthenticated])

  return {
    ...state,
    startAuth,
    logout
  }
}
