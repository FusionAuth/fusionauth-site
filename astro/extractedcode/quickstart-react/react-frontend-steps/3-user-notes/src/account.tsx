import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useFusionAuth } from '@fusionauth/react-sdk'

export default function Account() {
  const { isLoggedIn, userInfo, startLogout } = useFusionAuth()
  const [note, setNote] = useState<string>()
  const [saved, setSaved] = useState(false)

  // send users who aren't logged in back to the home page
  if (!isLoggedIn) return <Navigate to="/" />
  // show the page once the SDK has fetched the user's data
  if (!userInfo) return null

  // sub is the user's FusionAuth Id, so each user gets their own note
  const noteKey = `note-${userInfo.sub}`
  const shownNote = note ?? localStorage.getItem(noteKey) ?? `Hello ${userInfo.given_name ?? userInfo.email}! This note is yours alone.`

  function saveNote() {
    localStorage.setItem(noteKey, shownNote)
    setSaved(true)
  }

  return (
    <div>
      <div className="titlebar">
        <span className="white">{userInfo.email}</span>
        <button className="button" onClick={() => startLogout()}>Logout</button>
      </div>
      <div className="centerContainer">
        <h2>Your note</h2>
        <textarea className="note" value={shownNote} onChange={(e) => { setNote(e.target.value); setSaved(false) }} />
        <button className="button" onClick={saveNote}>Save note</button>
        {saved && <p>Saved</p>}
      </div>
    </div>
  )
}
