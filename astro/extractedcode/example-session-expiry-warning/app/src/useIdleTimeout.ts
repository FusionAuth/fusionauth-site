import { useCallback, useEffect, useRef, useState } from 'react'

// localStorage is shared by every tab, so activity in one tab keeps the others open
const LAST_ACTIVITY_KEY = 'lastActivityAt'
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart']

interface IdleTimeoutOptions {
  enabled: boolean
  idleSeconds: number
  warningSeconds: number
  onTimeout: () => void
}

// returns the seconds left once the warning period starts, and null before then
export function useIdleTimeout({ enabled, idleSeconds, warningSeconds, onTimeout }: IdleTimeoutOptions) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const warningShown = useRef(false)
  const onTimeoutRef = useRef(onTimeout)

  useEffect(() => {
    onTimeoutRef.current = onTimeout
  }, [onTimeout])

  const markActive = useCallback(() => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()))
    warningShown.current = false
    setSecondsLeft(null)
  }, [])

  useEffect(() => {
    if (!enabled) {
      return
    }
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()))

    // once the warning shows, only the warning's button counts as activity
    const onActivity = () => {
      if (!warningShown.current) {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()))
      }
    }
    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, onActivity, { passive: true }))

    const timer = setInterval(() => {
      const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || Date.now()
      const left = Math.ceil(idleSeconds - (Date.now() - lastActivity) / 1000)
      if (left <= 0) {
        clearInterval(timer)
        onTimeoutRef.current()
        return
      }
      warningShown.current = left <= warningSeconds
      setSecondsLeft(warningShown.current ? left : null)
    }, 1000)

    return () => {
      clearInterval(timer)
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, onActivity))
    }
  }, [enabled, idleSeconds, warningSeconds])

  return { secondsLeft, markActive }
}
