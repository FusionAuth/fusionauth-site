/*
 * Copyright (c) 2019-2026, FusionAuth, All Rights Reserved
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific
 * language governing permissions and limitations under the License.
 */

// :snippet-start: builder
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Builds the value of an OAuth 1.0a Authorization header, signed with HMAC-SHA1 per RFC 5849.
 * The builder doesn't support the RSA-SHA1 or PLAINTEXT signature methods.
 */
public class OAuth1AuthorizationHeaderBuilder {
  // https://datatracker.ietf.org/doc/html/rfc3986#section-2.3
  private static final String UNRESERVED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~";

  private static final SecureRandom RANDOM = new SecureRandom();

  public String consumerSecret;

  public String method;

  // the oauth_ and form body parameters, in the order added; the header keeps this order
  public Map<String, String> parameters = new LinkedHashMap<>();

  public String parameterString;

  public String signature;

  public String signatureBaseString;

  public String signingKey;

  public String tokenSecret;

  public String url;

  /**
   * Percent-encodes the UTF-8 bytes of a string, leaving only the RFC 3986 unreserved characters as they are.
   *
   * @param s the string to encode
   * @return the encoded string
   */
  public static String encode(String s) {
    StringBuilder out = new StringBuilder();
    for (byte b : s.getBytes(StandardCharsets.UTF_8)) {
      if (b >= 0 && UNRESERVED.indexOf(b) >= 0) {
        out.append((char) b);
      } else {
        out.append(String.format("%%%02X", b & 0xFF));
      }
    }
    return out.toString();
  }

  public String build() {
    if (!parameters.containsKey("oauth_timestamp")) {
      parameters.put("oauth_timestamp", Long.toString(Instant.now().getEpochSecond()));
    }
    if (!parameters.containsKey("oauth_nonce")) {
      byte[] bytes = new byte[24];
      RANDOM.nextBytes(bytes);
      parameters.put("oauth_nonce", Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    }
    parameters.put("oauth_signature_method", "HMAC-SHA1");
    parameters.put("oauth_version", "1.0");

    // the signature covers the query string parameters, which can repeat a name, but the base string URI leaves the query out
    URI uri = URI.create(url);
    List<String[]> signed = new ArrayList<>();
    parameters.forEach((name, value) -> signed.add(new String[]{name, value}));
    if (uri.getRawQuery() != null) {
      for (String pair : uri.getRawQuery().split("&")) {
        String[] nameValue = pair.split("=", 2);
        signed.add(new String[]{decode(nameValue[0]), nameValue.length > 1 ? decode(nameValue[1]) : ""});
      }
    }

    // sort by encoded name, then by encoded value
    parameterString = signed.stream()
                            .map(p -> new String[]{encode(p[0]), encode(p[1])})
                            .sorted(Comparator.<String[], String>comparing(p -> p[0]).thenComparing(p -> p[1]))
                            .map(p -> p[0] + "=" + p[1])
                            .collect(Collectors.joining("&"));

    signatureBaseString = method.toUpperCase() + "&" + encode(baseStringURI(uri)) + "&" + encode(parameterString);

    if (signingKey == null) {
      signingKey = encode(consumerSecret) + "&" + (tokenSecret == null ? "" : encode(tokenSecret));
    }
    signature = sign(signingKey, signatureBaseString);

    // the header carries only the oauth_ parameters; send the others in the query string or the form body
    Map<String, String> header = new LinkedHashMap<>();
    parameters.forEach((name, value) -> {
      if (name.startsWith("oauth_")) {
        header.put(name, value);
      }
    });
    header.put("oauth_signature", signature);
    return "OAuth " + header.entrySet().stream()
                            .map(e -> encode(e.getKey()) + "=\"" + encode(e.getValue()) + "\"")
                            .collect(Collectors.joining(", "));
  }

  public OAuth1AuthorizationHeaderBuilder withConsumerSecret(String consumerSecret) {
    this.consumerSecret = consumerSecret;
    return this;
  }

  public OAuth1AuthorizationHeaderBuilder withMethod(String method) {
    this.method = method;
    return this;
  }

  /**
   * Adds a parameter to sign: an oauth_ parameter, or a form body parameter of an application/x-www-form-urlencoded request.
   * Leave query string parameters in the URL instead. A repeated name replaces the earlier value.
   */
  public OAuth1AuthorizationHeaderBuilder withParameter(String name, String value) {
    parameters.put(name, value);
    return this;
  }

  public OAuth1AuthorizationHeaderBuilder withTokenSecret(String tokenSecret) {
    this.tokenSecret = tokenSecret;
    return this;
  }

  /**
   * Sets the request URL, including any query string.
   */
  public OAuth1AuthorizationHeaderBuilder withURL(String url) {
    this.url = url;
    return this;
  }

  // scheme and host in lowercase, the default port left out, and no query or fragment, per RFC 5849 section 3.4.1.2
  private static String baseStringURI(URI uri) {
    String scheme = uri.getScheme().toLowerCase();
    int port = uri.getPort();
    boolean defaultPort = port == -1 || (scheme.equals("http") && port == 80) || (scheme.equals("https") && port == 443);
    String path = uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
    return scheme + "://" + uri.getHost().toLowerCase() + (defaultPort ? "" : ":" + port) + path;
  }

  private static String decode(String s) {
    return URLDecoder.decode(s, StandardCharsets.UTF_8);
  }

  private static String sign(String key, String message) {
    try {
      Mac mac = Mac.getInstance("HmacSHA1");
      mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
      return Base64.getEncoder().encodeToString(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
// :snippet-end:
