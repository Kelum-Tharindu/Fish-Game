package com.fishcounter.backend.security;

import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.MappedJwtClaimSetConverter;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Verifies the Google ID token the browser obtained from Google Identity Services.
 *
 * <p>The signature is checked against Google's published keys; the issuer, the audience (this
 * application's own client id), the expiry and a verified e-mail are all required. The token is
 * never trusted for anything before {@link #verify(String)} returns.
 */
@Service
public class GoogleTokenVerifier {
  static final String JWK_SET_URI = "https://www.googleapis.com/oauth2/v3/certs";
  private static final List<String> ISSUERS =
      List.of("https://accounts.google.com", "accounts.google.com");

  /** What we learn about the player from a verified Google token. */
  public record GoogleIdentity(String subject, String email, String name, String pictureUrl) {}

  private final String clientId;
  private final JwtDecoder decoder;

  @org.springframework.beans.factory.annotation.Autowired
  public GoogleTokenVerifier(@Value("${app.google.client-id:}") String clientId) {
    this(clientId, productionDecoder(clientId));
  }

  /** Test seam: supply any decoder (the validators still come from {@link #validators}). */
  GoogleTokenVerifier(String clientId, JwtDecoder decoder) {
    this.clientId = clientId == null ? "" : clientId.trim();
    this.decoder = decoder;
  }

  public boolean isConfigured() {
    return !clientId.isEmpty();
  }

  public GoogleIdentity verify(String credential) {
    if (!isConfigured() || decoder == null) {
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Google sign-in is not configured on the server");
    }
    final Jwt jwt;
    try {
      jwt = decoder.decode(credential);
    } catch (JwtException ex) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google sign-in token");
    }
    String subject = jwt.getSubject();
    String email = jwt.getClaimAsString("email");
    if (subject == null || subject.isBlank() || subject.length() > 64) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google sign-in token");
    }
    if (email == null || email.isBlank() || !emailVerified(jwt)) {
      throw new ResponseStatusException(
          HttpStatus.UNAUTHORIZED, "Your Google account must have a verified e-mail address");
    }
    return new GoogleIdentity(
        subject, email, jwt.getClaimAsString("name"), jwt.getClaimAsString("picture"));
  }

  /** Google sends {@code email_verified} as a boolean (sometimes the string "true"). */
  private static boolean emailVerified(Jwt jwt) {
    Object value = jwt.getClaims().get("email_verified");
    return Boolean.TRUE.equals(value) || "true".equals(value);
  }

  static OAuth2TokenValidator<Jwt> validators(String clientId) {
    OAuth2TokenValidator<Jwt> issuer =
        jwt ->
            // Read "iss" as a plain string: Google may send the bare "accounts.google.com".
            ISSUERS.contains(jwt.getClaimAsString("iss"))
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Wrong token issuer", null));
    OAuth2TokenValidator<Jwt> audience =
        jwt ->
            jwt.getAudience() != null && jwt.getAudience().contains(clientId)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Wrong token audience", null));
    // createDefault() adds the expiry / not-before checks.
    return new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefault(), issuer, audience);
  }

  /** Shared by production and tests so both apply exactly the same claim handling and rules. */
  static NimbusJwtDecoder configure(NimbusJwtDecoder decoder, String clientId) {
    // Spring converts "iss" to a URL by default, which rejects Google's bare-host issuer form.
    decoder.setClaimSetConverter(
        MappedJwtClaimSetConverter.withDefaults(
            Map.of(JwtClaimNames.ISS, issuer -> issuer == null ? null : issuer.toString())));
    decoder.setJwtValidator(validators(clientId));
    return decoder;
  }

  private static JwtDecoder productionDecoder(String clientId) {
    if (clientId == null || clientId.isBlank()) return null;
    return configure(
        NimbusJwtDecoder.withJwkSetUri(JWK_SET_URI).jwsAlgorithm(SignatureAlgorithm.RS256).build(),
        clientId.trim());
  }
}
