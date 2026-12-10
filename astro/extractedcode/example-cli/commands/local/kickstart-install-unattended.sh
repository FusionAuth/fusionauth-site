export FUSIONAUTH_ADMIN_PASSWORD='<admin-password>'
npx fusionauth kickstart:install fusionauth \
  --admin-email <admin-email> \
  --admin-password-env FUSIONAUTH_ADMIN_PASSWORD \
  --application-name "Example App"
