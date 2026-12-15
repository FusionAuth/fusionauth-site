npx fusionauth check:signing-keys --json > signing-keys.json
jq -r '.keys[] | select(.inUse and .cnsa1.status != "compliant") | .name' signing-keys.json
