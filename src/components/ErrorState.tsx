import { useEffect, useRef } from 'preact/hooks'
import { useI18n } from '../i18n'
import '../styles/loading.css'

interface ErrorStateProps {
  message?: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const { t } = useI18n()
  const retryRef = useRef<HTMLButtonElement>(null)

  // OK must work at once: this screen has no key handlers of its own.
  useEffect(() => { retryRef.current?.focus() }, [])

  return (
    <div class="error-state">
      <span class="error-message">{message || t.errorLoading}</span>
      {onRetry && (
        <button ref={retryRef} class="error-retry-button" onClick={onRetry}>
          {t.retry}
        </button>
      )}
    </div>
  )
}
