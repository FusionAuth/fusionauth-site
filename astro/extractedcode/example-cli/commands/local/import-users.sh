for file in tmp/output*; do
  curl --fail-with-body -s -X POST "$FUSIONAUTH_HOST/api/user/import" \
    -H "Authorization: $FUSIONAUTH_API_KEY" \
    -H "Content-Type: application/json" \
    --data-binary "@$file"
done
