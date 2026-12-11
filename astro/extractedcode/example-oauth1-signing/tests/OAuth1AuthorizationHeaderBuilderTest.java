// plain java so the test needs no build tool or dependencies
public class OAuth1AuthorizationHeaderBuilderTest {
  private static int failures = 0;

  public static void main(String[] args) {
    requestTokenMatchesTheArticle();
    queryStringMatchesTheXExample();
    baseStringMatchesTheRFC();
    encodesUTF8Bytes();
    normalizesTheBaseURL();
    generatesANonce();
    if (failures > 0) {
      System.out.println(failures + " check(s) failed");
      System.exit(1);
    }
    System.out.println("all checks passed");
  }

  // the request_token example in the article, with the timestamp from its output
  static void requestTokenMatchesTheArticle() {
    // :snippet-start: requesttoken
    String authorization = new OAuth1AuthorizationHeaderBuilder()
        .withMethod("POST")
        .withURL("https://api.twitter.com/oauth/request_token")
        .withConsumerSecret("gikDkNsIS7Xpc1eFtgt38lnZFBarywiOtEyyUBGZ3x2fj6d3gz")
        .withParameter("oauth_callback", "https://login.piedpiper.com/callback")
        .withParameter("oauth_consumer_key", "T62nvXkMrZyTeRYK2vBmGiFUq")
        .withParameter("oauth_nonce", "tp9pdk9frXwLOwt3")
        // :remove-start:
        .withParameter("oauth_timestamp", "1554175774")
        // :remove-end:
        .build();
    // :snippet-end:
    check("request_token header", authorization,
        "OAuth oauth_callback=\"https%3A%2F%2Flogin.piedpiper.com%2Fcallback\", oauth_consumer_key=\"T62nvXkMrZyTeRYK2vBmGiFUq\", "
            + "oauth_nonce=\"tp9pdk9frXwLOwt3\", oauth_timestamp=\"1554175774\", oauth_signature_method=\"HMAC-SHA1\", "
            + "oauth_version=\"1.0\", oauth_signature=\"tYJE4EV0ZoXYX6jsAfQuQvLpjOA%3D\"");
  }

  // the example in X's "Creating a signature" docs, which has a query string and a form body parameter
  static void queryStringMatchesTheXExample() {
    // :snippet-start: querystring
    OAuth1AuthorizationHeaderBuilder builder = new OAuth1AuthorizationHeaderBuilder()
        .withMethod("POST")
        .withURL("https://api.x.com/1.1/statuses/update.json?include_entities=true")
        .withConsumerSecret("kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw")
        .withTokenSecret("LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE")
        .withParameter("status", "Hello Ladies + Gentlemen, a signed OAuth request!")
        .withParameter("oauth_consumer_key", "xvz1evFS4wEEPTGEFPHBog")
        .withParameter("oauth_nonce", "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg")
        .withParameter("oauth_timestamp", "1318622958")
        .withParameter("oauth_token", "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb");
    String authorization = builder.build();
    // :snippet-end:
    check("X example signature", builder.signature, "Ls93hJiZbQ3akF3HF3x1Bz8/zU4=");
    check("X example base string", builder.signatureBaseString,
        "POST&https%3A%2F%2Fapi.x.com%2F1.1%2Fstatuses%2Fupdate.json&include_entities%3Dtrue%26oauth_consumer_key%3Dxvz1evFS4wEEPTGEFPHBog"
            + "%26oauth_nonce%3DkYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1318622958"
            + "%26oauth_token%3D370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb%26oauth_version%3D1.0"
            + "%26status%3DHello%2520Ladies%2520%252B%2520Gentlemen%252C%2520a%2520signed%2520OAuth%2520request%2521");
    checkTrue("header leaves out the body parameter", !authorization.contains("status="));
    checkTrue("header leaves out the query parameter", !authorization.contains("include_entities"));
    checkTrue("header quotes values", authorization.contains("oauth_signature=\"Ls93hJiZbQ3akF3HF3x1Bz8%2FzU4%3D\""));
  }

  // the example in RFC 5849 section 3.4.1.1, which repeats a name across the query and the body
  static void baseStringMatchesTheRFC() {
    OAuth1AuthorizationHeaderBuilder builder = new OAuth1AuthorizationHeaderBuilder()
        .withMethod("POST")
        .withURL("http://example.com/request?b5=%3D%253D&a3=a&c%40=&a2=r%20b")
        .withConsumerSecret("j49sk3j29djd")
        .withTokenSecret("dh893hdasih9")
        .withParameter("oauth_consumer_key", "9djdj82h48djs9d2")
        .withParameter("oauth_token", "kkk9d7dh3k39sjv7")
        .withParameter("oauth_timestamp", "137131201")
        .withParameter("oauth_nonce", "7d8f3e4a")
        .withParameter("c2", "")
        .withParameter("a3", "2 q");
    builder.build();
    // the RFC request leaves out oauth_version, which this builder always sends, so it sorts in last
    check("RFC 5849 base string", builder.signatureBaseString,
        "POST&http%3A%2F%2Fexample.com%2Frequest&a2%3Dr%2520b%26a3%3D2%2520q%26a3%3Da%26b5%3D%253D%25253D%26c%2540%3D%26c2%3D"
            + "%26oauth_consumer_key%3D9djdj82h48djs9d2%26oauth_nonce%3D7d8f3e4a%26oauth_signature_method%3DHMAC-SHA1"
            + "%26oauth_timestamp%3D137131201%26oauth_token%3Dkkk9d7dh3k39sjv7%26oauth_version%3D1.0");
  }

  static void encodesUTF8Bytes() {
    check("UTF-8 encoding", OAuth1AuthorizationHeaderBuilder.encode("café ☃"), "caf%C3%A9%20%E2%98%83");
    check("reserved characters", OAuth1AuthorizationHeaderBuilder.encode("a+b=c&d~e"), "a%2Bb%3Dc%26d~e");
  }

  static void normalizesTheBaseURL() {
    check("default port and case", baseString("HTTPS://API.Example.com:443/Path?b=2&a=1"),
        "GET&https%3A%2F%2Fapi.example.com%2FPath&");
    check("non-default port kept", baseString("http://example.com:8080/x"), "GET&http%3A%2F%2Fexample.com%3A8080%2Fx&");
    OAuth1AuthorizationHeaderBuilder repeated = new OAuth1AuthorizationHeaderBuilder()
        .withMethod("GET").withURL("https://example.com/?a=2&a=1&b=x+y").withConsumerSecret("s")
        .withParameter("oauth_nonce", "n").withParameter("oauth_timestamp", "1");
    repeated.build();
    check("repeated names sort by value, + decodes to a space", repeated.parameterString,
        "a=1&a=2&b=x%20y&oauth_nonce=n&oauth_signature_method=HMAC-SHA1&oauth_timestamp=1&oauth_version=1.0");
  }

  static void generatesANonce() {
    OAuth1AuthorizationHeaderBuilder a = new OAuth1AuthorizationHeaderBuilder().withMethod("GET").withURL("https://example.com/").withConsumerSecret("s");
    OAuth1AuthorizationHeaderBuilder b = new OAuth1AuthorizationHeaderBuilder().withMethod("GET").withURL("https://example.com/").withConsumerSecret("s");
    checkTrue("generated nonces differ", !a.build().equals(b.build()));
  }

  // the base string up to the parameter string
  private static String baseString(String url) {
    OAuth1AuthorizationHeaderBuilder builder = new OAuth1AuthorizationHeaderBuilder().withMethod("GET").withURL(url).withConsumerSecret("s");
    builder.build();
    return builder.signatureBaseString.substring(0, builder.signatureBaseString.lastIndexOf('&') + 1);
  }

  private static void check(String name, String actual, String expected) {
    checkTrue(name + "\n  expected: " + expected + "\n  actual:   " + actual, expected.equals(actual));
  }

  private static void checkTrue(String name, boolean ok) {
    if (!ok) {
      failures++;
      System.out.println("FAIL: " + name);
    }
  }
}
