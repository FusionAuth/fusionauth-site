# OAuth 1.0a Signed Request Example

A Java class that builds a signed OAuth 1.0a `Authorization` header with HMAC-SHA1, per [RFC 5849](https://datatracker.ietf.org/doc/html/rfc5849). The [OAuth V1 Signed Requests](https://fusionauth.io/articles/oauth/oauth-v1-signed-requests) article explains the code.

The class has no dependencies beyond the JDK, and needs Java 11 or later.

## Run the Tests

The tests check the class against the signature example in the X developer documentation, which includes a query string and a form body parameter.

```shell-session
bash tests/test.sh
```

The script uses `javac` when a JDK is installed, and Docker otherwise.
