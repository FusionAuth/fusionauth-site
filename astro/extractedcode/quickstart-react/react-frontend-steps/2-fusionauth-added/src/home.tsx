import { useFusionAuth } from '@fusionauth/react-sdk'

export default function Home() {
  const { isLoggedIn, userInfo, startLogin, startLogout } = useFusionAuth()

  return (
    <div>
      <div className="titlebar">
        {isLoggedIn ? (
          <>
            <span className="white">{userInfo?.email}</span>
            <button className="button" onClick={() => startLogout()}>Logout</button>
          </>
        ) : (
          <button className="button" onClick={() => startLogin()}>Login</button>
        )}
      </div>
      <div className="centerContainer">
        <div>Log in to request your information</div>
      </div>
    </div>
  )
}
