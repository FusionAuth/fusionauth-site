npx fusionauth application:update <application-id> \
  --prop oauthConfiguration.logoutURL=http://localhost:3000/logged-out \
  --prop 'oauthConfiguration.authorizedRedirectURLs=["http://localhost:3000/callback","http://localhost:3000/silent-renew"]'
