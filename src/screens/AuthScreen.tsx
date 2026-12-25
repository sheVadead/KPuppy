import { useEffect } from 'preact/hooks'
import { AuthQr } from '../components/AuthQr'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { useKeyboardNavigation } from '../hooks'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { platformBack } from '../webos/service'
import '../styles/auth.css'

interface AuthScreenProps {
  onAuthenticated: () => void
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const { t } = useI18n()
  const { isAuthenticated, isLoading, userCode, error, startAuth } = useAuth()

  useEffect(() => {
    if (!userCode && !isLoading && !isAuthenticated && !error) {
      startAuth()
    }
  }, [userCode, isLoading, isAuthenticated, error, startAuth])

  useEffect(() => {
    if (isAuthenticated) {
      onAuthenticated()
    }
  }, [isAuthenticated, onAuthenticated])

  const expired = error !== null && error.indexOf('expired') >= 0

  // There is no menu before sign-in: Back leaves the app.
  useKeyboardNavigation({
    onEnter: () => { if (error && !isLoading) startAuth() },
    onBack: platformBack
  })

  return (
    <div class="auth-screen">
      <div class="auth-brand">{t.appName}</div>

      {error ? (
        <div class="auth-problem">
          <h1 class="ui-title auth-title">{expired ? t.authExpired : t.authFailed}</h1>
          {!expired && <p class="auth-error" role="alert">{error}</p>}
          <button type="button" class="ui-button focused auth-retry" onClick={startAuth}>{t.authNewCode}</button>
        </div>
      ) : userCode ? (
        <div class="auth-card">
          <div class="auth-steps">
            <h1 class="ui-title auth-title">{t.authTitle}</h1>
            <p class="auth-instruction">{t.authInstructions}</p>
            <p class="auth-url">{t.authVisit}</p>
            <p class="auth-instruction">{t.authEnterCode}</p>
            <div class="auth-code">{userCode}</div>
            <div class="auth-polling" role="status">
              <div class="auth-polling-dot" />
              <span>{t.authWaiting}</span>
            </div>
          </div>
          <div class="auth-scan">
            <AuthQr />
            <p>{t.authScan}</p>
          </div>
        </div>
      ) : (
        <div class="auth-problem" role="status">
          <LoadingSpinner size="lg" />
          <p class="auth-instruction">{t.loading}</p>
        </div>
      )}
    </div>
  )
}
