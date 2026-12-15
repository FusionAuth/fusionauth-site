import { Navigate } from 'react-router-dom'
import { useFusionAuth } from '@fusionauth/react-sdk'

export default function Account() {
  const { isLoggedIn, userInfo, startLogout } = useFusionAuth()

  // send users who aren't logged in back to the home page
  if (!isLoggedIn) return <Navigate to="/" />
  // show the page once the SDK has fetched the user's data
  if (!userInfo) return null

  return (
    <div>
      <div className="titlebar">
        <span className="white">{userInfo.email}</span>
        <button className="button" onClick={() => startLogout()}>Logout</button>
      </div>
      <div className="centerContainer">
        <p>Your note will display here</p>
      </div>
    </div>
  )
}
