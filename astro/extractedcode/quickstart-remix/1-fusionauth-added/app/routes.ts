import { get, post, route } from 'remix/routes'

export const routes = route({
  assets: get('/assets/*path'),
  home: get('/'),
  save: post('/'),
  login: get('/login'),
  loginStart: get('/login/start'),
  callback: get('/oauth-callback'),
  logout: post('/logout'),
})
