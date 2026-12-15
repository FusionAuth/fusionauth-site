# Token Fingerprint Example

Two Node.js functions that bind a hardened cookie to an access token with an HMAC of the token's `jti` claim. The [Token Sidejacking](https://fusionauth.io/articles/tokens/token-sidejacking) article explains when to use the binding.

The functions have no dependencies beyond Node.js `18` or later.

## Run the Tests

The tests check that a matching cookie passes, and that a missing, tampered, short, or mismatched cookie fails.

```shell-session
bash tests/test.sh
```

The script uses `node` when Node.js is installed, and Docker otherwise.
