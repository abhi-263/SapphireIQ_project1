import { useEffect, useRef, useState } from 'react'
import { API_BASE_URL } from './config'
import { setAuthSession } from './auth'
import './AuthModal.css'

const AUTH_API = `${API_BASE_URL}/api/auth`
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function AuthModal({ isOpen, onClose, onSuccess }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [gisReady, setGisReady] = useState(false)
  const [error, setError] = useState('')

  const googleButtonRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const onSuccessRef = useRef(onSuccess)

  useEffect(() => {
    onCloseRef.current = onClose
    onSuccessRef.current = onSuccess
  }, [onClose, onSuccess])

  useEffect(() => {
    if (!isOpen || !GOOGLE_CLIENT_ID) {
      return
    }

    let cancelled = false
    let pollTimer = null

    async function handleCredentialResponse(response) {
      if (!response?.credential) {
        setError('Google sign-in was cancelled or did not return a credential.')
        return
      }

      setError('')
      setGoogleLoading(true)

      try {
        const res = await fetch(`${AUTH_API}/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential: response.credential }),
        })

        const data = await res.json().catch(() => ({}))

        if (!res.ok || !data.token) {
          throw new Error(data.message || 'Google sign-in failed')
        }

        setAuthSession(data.token, data.user)
        if (onSuccessRef.current) onSuccessRef.current(data.user)
        onCloseRef.current()
      } catch (err) {
        setError(err.message || 'Google sign-in failed. Please try again.')
      } finally {
        setGoogleLoading(false)
      }
    }

    function initGoogleButton() {
      const gis = window.google?.accounts?.id
      if (!gis || !googleButtonRef.current || cancelled) {
        return false
      }

      gis.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
      })

      googleButtonRef.current.innerHTML = ''
      const buttonWidth = Math.min(364, googleButtonRef.current.offsetWidth || 364)
      gis.renderButton(googleButtonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: buttonWidth,
      })
      setGisReady(true)
      return true
    }

    if (!initGoogleButton()) {
      pollTimer = window.setInterval(() => {
        if (initGoogleButton()) {
          window.clearInterval(pollTimer)
        }
      }, 200)
    }

    return () => {
      cancelled = true
      if (pollTimer) window.clearInterval(pollTimer)
    }
  }, [isOpen, mode])

  if (!isOpen) return null

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      if (mode === 'register') {
        const regRes = await fetch(`${AUTH_API}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        })
        const regData = await regRes.json().catch(() => ({}))
        if (!regRes.ok) {
          throw new Error(regData.message || 'Registration failed')
        }
      }

      const loginRes = await fetch(`${AUTH_API}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const loginData = await loginRes.json().catch(() => ({}))

      if (!loginRes.ok || !loginData.token) {
        throw new Error(loginData.message || 'Login failed')
      }

      setAuthSession(loginData.token, loginData.user)
      setName('')
      setPassword('')
      if (onSuccess) onSuccess(loginData.user)
      onClose()
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleFallbackGoogleClick() {
    if (!GOOGLE_CLIENT_ID) {
      setError(
        'Google Sign-In is not configured yet. Set VITE_GOOGLE_CLIENT_ID in frontend/.env.'
      )
      return
    }
    setError('Google Sign-In script is still loading. Please try again.')
  }

  return (
    <div className="auth-modal-backdrop" onClick={onClose}>
      <div
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="auth-modal-header">
          <h2 id="auth-modal-title">
            {mode === 'login' ? 'Sign in to SapphireIQ' : 'Create an account'}
          </h2>
          <button
            type="button"
            className="auth-close-button"
            aria-label="Close authentication modal"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="auth-field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button
            type="submit"
            className="auth-submit-button"
            disabled={submitting || googleLoading}
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <div className="auth-divider">
          <span>or</span>
        </div>

        <div className="google-auth-container">
          {GOOGLE_CLIENT_ID && (
            <div
              ref={googleButtonRef}
              className={`google-gis-slot ${googleLoading ? 'google-loading' : ''}`}
            />
          )}

          {(!GOOGLE_CLIENT_ID || !gisReady) && (
            <button
              type="button"
              className="google-fallback-button"
              disabled={submitting || googleLoading}
              onClick={handleFallbackGoogleClick}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {googleLoading ? 'Signing in with Google...' : 'Continue with Google'}
              </span>
            </button>
          )}
        </div>

        <p className="auth-switch">
          {mode === 'login' ? (
            <>
              New to SapphireIQ?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register')
                  setError('')
                }}
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError('')
                }}
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  )
}

export default AuthModal
