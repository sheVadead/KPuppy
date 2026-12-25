import { useState, useEffect, useCallback, useRef } from 'preact/hooks'
import { getUser, User } from '../api/kinopub'
import { useKeyboardNavigation, KeyboardHandlers } from '../hooks'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ScreenMessage } from '../components/ScreenMessage'
import { forwardKeys } from '../hooks/forwardKeys'
import { useI18n } from '../i18n'
import { formatUnixDate } from '../utils/formatDate'
import '../styles/sections.css'
import '../styles/user.css'

interface UserScreenProps {
  onNavigateToMenu: () => void
  onLogout: () => void
  isActive: boolean
}

export function UserScreen({ onNavigateToMenu, onLogout, isActive }: UserScreenProps) {
  const { t, language } = useI18n()
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [confirming, setConfirming] = useState(false)
  const dialogKeys = useRef<KeyboardHandlers>({})
  const messageKeys = useRef<KeyboardHandlers>({})

  const loadUser = useCallback(async () => {
    setStatus('loading')
    try {
      setUser(await getUser())
      setStatus('ready')
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to load user:', err)
      setStatus('error')
    }
  }, [])

  useEffect(() => { void loadUser() }, [loadUser])

  const askLogout = () => setConfirming(true)

  useKeyboardNavigation(confirming || status !== 'ready' ? forwardKeys(confirming ? dialogKeys : messageKeys) : {
    onLeft: onNavigateToMenu,
    onBack: onNavigateToMenu,
    onEnter: askLogout
  }, isActive)

  const subscription = user?.subscription

  return (
    <div class="section-screen user-screen">
      <div class="section-head">
        <h1 class="ui-title">{t.profile}</h1>
      </div>

      {status !== 'ready' && (
        <ScreenMessage
          key={status}
          loading={status === 'loading'}
          text={status === 'loading' ? t.loading : t.errorLoading}
          hint={status === 'loading' ? t.sectionsBackHint : undefined}
          actions={status === 'loading' ? [] : [
            { label: t.retry, onSelect: () => { void loadUser() } },
            { label: t.logout, onSelect: askLogout }
          ]}
          keys={messageKeys}
          hasFocus={!confirming}
          onBack={onNavigateToMenu}
          onLeftEdge={onNavigateToMenu}
        />
      )}

      {status === 'ready' && user && (
        <>
          <div class="user-card">
            <div class="user-avatar">
              {user.avatar ? (
                <img src={user.avatar} alt="" class="user-avatar-image" />
              ) : (
                <div class="user-avatar-placeholder">{user.username.charAt(0).toUpperCase() || '?'}</div>
              )}
            </div>
            <div class="user-info">
              <h2 class="user-username">{user.username || '—'}</h2>
              <dl class="user-facts">
                <div class="user-fact">
                  <dt>{t.subscription}</dt>
                  <dd class={`user-subscription-badge ${subscription?.active ? 'active' : 'inactive'}`}>
                    {subscription?.active ? t.subscriptionActive : t.subscriptionInactive}
                  </dd>
                </div>
                {subscription?.active && (
                  <>
                    <div class="user-fact">
                      <dt>{t.expires}</dt>
                      <dd>{formatUnixDate(subscription.endTime, language)}</dd>
                    </div>
                    <div class="user-fact">
                      <dt>{t.daysLeft}</dt>
                      <dd>{subscription.days}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </div>
          <div class="user-actions">
            <button type="button" class="ui-button user-logout-button focused" onClick={askLogout}>
              {t.logout}
            </button>
          </div>
        </>
      )}

      {confirming && (
        <ConfirmDialog
          title={t.logoutConfirm}
          confirmLabel={t.logout}
          keys={dialogKeys}
          onConfirm={onLogout}
          onCancel={() => setConfirming(false)}
        >
          <p>{t.logoutConfirmText}</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
