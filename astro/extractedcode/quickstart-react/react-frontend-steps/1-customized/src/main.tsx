import './App.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import Home from './home'
import Account from './account'

const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  { path: '/account', element: <Account /> },
  { path: '*', element: <Navigate to="/" /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
