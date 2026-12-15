import { useEffect, useRef } from 'react'
import { useFusionAuth } from '@fusionauth/react-sdk'
import { useIdleTimeout } from './useIdleTimeout'
import SessionExpiryWarning from './SessionExpiryWarning'

const idleSeconds = Number(import.meta.env.VITE_IDLE_TIMEOUT_SECONDS ?? 30 * 60)
const warningSeconds = Number(import.meta.env.VITE_WARNING_SECONDS ?? 5 * 60)

export default function App() {
  const { isLoggedIn, userInfo, startLogin, startLogout, refreshToken } = useFusionAuth()
  const { secondsLeft, markActive } = useIdleTimeout({
    enabled: isLoggedIn,
    idleSeconds,
    warningSeconds,
    onTimeout: startLogout,
  })

  // a failed auto refresh only clears the app session, so also end the SSO session
  const wasLoggedIn = useRef(false)
  useEffect(() => {
    if (wasLoggedIn.current && !isLoggedIn) {
      startLogout()
    }
    wasLoggedIn.current = isLoggedIn
  }, [isLoggedIn, startLogout])

  async function stayLoggedIn() {
    try {
      // a successful refresh also confirms that FusionAuth hasn't revoked the session
      await refreshToken()
      markActive()
    } catch {
      startLogout()
    }
  }

  return (
    <div>
      <div className="titlebar">
        {isLoggedIn ? (
          <>
            <span className="white">{userInfo?.email}</span>
            <button className="button" onClick={() => startLogout()}>Log out</button>
          </>
        ) : (
          <button className="button" onClick={() => startLogin()}>Log in</button>
        )}
      </div>
      <div className="centerContainer">
        {isLoggedIn ? <p>You're logged in. Stop using the page to see the expiry warning.</p> : <p>Log in to start the idle timer.</p>}
      </div>
      {isLoggedIn && secondsLeft !== null && (
        <SessionExpiryWarning secondsLeft={secondsLeft} onStay={stayLoggedIn} onLogout={() => startLogout()} />
      )}
    </div>
  )
}
