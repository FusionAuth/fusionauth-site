import './App.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { FusionAuthProvider, type FusionAuthProviderConfig } from '@fusionauth/react-sdk'
import Home from './home'
import Account from './account'

const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  { path: '/account', element: <Account /> },
  { path: '*', element: <Navigate to="/" /> },
])

const fusionAuthConfig: FusionAuthProviderConfig = {
  redirectUri: 'http://localhost:3000',
  postLogoutRedirectUri: 'http://localhost:3000',
  shouldAutoRefresh: true,
  shouldAutoFetchUserInfo: true,
  scope: 'openid email profile offline_access',
  clientId: 'e9fdb985-9173-4e01-9d73-ac2d60d1dc8e',
  serverUrl: 'http://localhost:9011',
  // send users to their account page once the login redirect finishes
  onRedirect: () => { router.navigate('/account') },
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FusionAuthProvider {...fusionAuthConfig}>
      <RouterProvider router={router} />
    </FusionAuthProvider>
  </StrictMode>,
)
