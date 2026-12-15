import './App.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FusionAuthProvider, type FusionAuthProviderConfig } from '@fusionauth/react-sdk'
import App from './App'

const fusionAuthConfig: FusionAuthProviderConfig = {
  clientId: 'e9fdb985-9173-4e01-9d73-ac2d60d1dc8e',
  serverUrl: 'http://localhost:9011',
  redirectUri: 'http://localhost:3000',
  postLogoutRedirectUri: 'http://localhost:3000',
  scope: 'openid email profile offline_access',
  // keeps the access token and the sliding refresh token current while the tab is open
  shouldAutoRefresh: true,
  shouldAutoFetchUserInfo: true,
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FusionAuthProvider {...fusionAuthConfig}>
      <App />
    </FusionAuthProvider>
  </StrictMode>,
)
