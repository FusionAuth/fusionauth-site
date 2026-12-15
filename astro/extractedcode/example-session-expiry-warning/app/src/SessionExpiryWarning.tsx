interface SessionExpiryWarningProps {
  secondsLeft: number
  onStay: () => void
  onLogout: () => void
}

export default function SessionExpiryWarning({ secondsLeft, onStay, onLogout }: SessionExpiryWarningProps) {
  const minutes = Math.floor(secondsLeft / 60)
  const seconds = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="overlay">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="expiry-title" aria-describedby="expiry-message">
        <h2 id="expiry-title">Your session is about to expire</h2>
        <p id="expiry-message">For your security, you'll be logged out in {minutes}:{seconds}. Are you still there?</p>
        <button className="button" onClick={onStay} autoFocus>Stay logged in</button>
        <button className="button secondary" onClick={onLogout}>Log out</button>
      </div>
    </div>
  )
}
