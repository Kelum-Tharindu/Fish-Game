package com.fishcounter.backend.security;

import static org.junit.jupiter.api.Assertions.*;

import com.fishcounter.backend.security.GoogleTokenVerifier.GoogleIdentity;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Exercises the verifier's own rules (issuer, audience, expiry, verified e-mail). Production uses
 * Google's RS256 keys; here tokens are HS256-signed with a test key, which does not change any of
 * those rules.
 */
class GoogleTokenVerifierTest {
  private static final String CLIENT_ID = "test-client.apps.googleusercontent.com";
  private static final SecretKeySpec KEY =
      new SecretKeySpec(
          "unit-test-key-at-least-32-bytes-long!!".getBytes(StandardCharsets.UTF_8), "HmacSHA256");

  private final JwtEncoder encoder =
      new NimbusJwtEncoder(new com.nimbusds.jose.jwk.source.ImmutableSecret<>(KEY));

  private GoogleTokenVerifier verifier(String clientId) {
    var decoder =
        GoogleTokenVerifier.configure(
            NimbusJwtDecoder.withSecretKey(KEY).macAlgorithm(MacAlgorithm.HS256).build(), CLIENT_ID);
    return new GoogleTokenVerifier(clientId, decoder);
  }

  private JwtClaimsSet.Builder validClaims() {
    Instant now = Instant.now();
    return JwtClaimsSet.builder()
        .issuer("https://accounts.google.com")
        .audience(List.of(CLIENT_ID))
        .subject("1234567890")
        .issuedAt(now)
        .expiresAt(now.plusSeconds(600))
        .claim("email", "diver@example.com")
        .claim("email_verified", true)
        .claim("name", "Dana Diver")
        .claim("picture", "https://lh3.googleusercontent.com/a/photo");
  }

  private String token(JwtClaimsSet claims) {
    return encoder
        .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
        .getTokenValue();
  }

  private void assertRejected(HttpStatus status, String credential) {
    var ex =
        assertThrows(
            ResponseStatusException.class, () -> verifier(CLIENT_ID).verify(credential));
    assertEquals(status, ex.getStatusCode());
  }

  @Test
  void acceptsAValidTokenAndReturnsTheIdentity() {
    GoogleIdentity id = verifier(CLIENT_ID).verify(token(validClaims().build()));
    assertEquals("1234567890", id.subject());
    assertEquals("diver@example.com", id.email());
    assertEquals("Dana Diver", id.name());
    assertEquals("https://lh3.googleusercontent.com/a/photo", id.pictureUrl());
  }

  @Test
  void acceptsTheBareIssuerFormAndStringEmailVerified() {
    var claims = validClaims().issuer("accounts.google.com").claim("email_verified", "true");
    assertEquals("1234567890", verifier(CLIENT_ID).verify(token(claims.build())).subject());
  }

  @Test
  void rejectsATokenIssuedForAnotherApplication() {
    assertRejected(
        HttpStatus.UNAUTHORIZED,
        token(validClaims().audience(List.of("someone-elses-client-id")).build()));
  }

  @Test
  void rejectsAWrongIssuer() {
    assertRejected(HttpStatus.UNAUTHORIZED, token(validClaims().issuer("https://evil.example").build()));
  }

  @Test
  void rejectsAnExpiredToken() {
    Instant past = Instant.now().minusSeconds(3600);
    assertRejected(
        HttpStatus.UNAUTHORIZED,
        token(validClaims().issuedAt(past.minusSeconds(60)).expiresAt(past).build()));
  }

  @Test
  void rejectsAnUnverifiedOrMissingEmail() {
    assertRejected(
        HttpStatus.UNAUTHORIZED, token(validClaims().claim("email_verified", false).build()));
    assertRejected(HttpStatus.UNAUTHORIZED, token(validClaims().claim("email", "").build()));
  }

  @Test
  void rejectsATamperedTokenAndGarbage() {
    String good = token(validClaims().build());
    String[] parts = good.split("\\.");
    String tampered =
        parts[0] + "." + parts[1] + "." + (parts[2].charAt(0) == 'A' ? 'B' : 'A') + parts[2].substring(1);
    assertRejected(HttpStatus.UNAUTHORIZED, tampered);
    assertRejected(HttpStatus.UNAUTHORIZED, "not-a-jwt");
  }

  @Test
  void isUnavailableWhenNoClientIdIsConfigured() {
    var unconfigured = new GoogleTokenVerifier("", null);
    assertFalse(unconfigured.isConfigured());
    var ex =
        assertThrows(
            ResponseStatusException.class,
            () -> unconfigured.verify(token(validClaims().build())));
    assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatusCode());
  }
}
