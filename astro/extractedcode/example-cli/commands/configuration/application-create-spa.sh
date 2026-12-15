npx fusionauth application:create \
  --profile spa \
  --name "Example SPA" \
  --redirect-uri http://localhost:3000/callback \
  --logout-url http://localhost:3000 \
  --authorized-origin-url http://localhost:3000
