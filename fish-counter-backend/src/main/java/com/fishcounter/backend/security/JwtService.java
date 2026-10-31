package com.fishcounter.backend.security;

import com.fishcounter.backend.dto.AuthDto;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;

@Configuration
public class JwtService {
  private static final long LIFETIME_SECONDS = 900;
  private final String secret;
  private final String issuer;

  public JwtService(@Value("${app.security.jwt-secret}") String secret,
                    @Value("${app.security.jwt-issuer}") String issuer) {
    this.secret = secret;
    this.issuer = issuer;
  }

  private SecretKeySpec key() {
    byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
    if (bytes.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 UTF-8 bytes");
    return new SecretKeySpec(bytes, "HmacSHA256");
  }

  @Bean
  JwtEncoder jwtEncoder() {
    return new NimbusJwtEncoder(new com.nimbusds.jose.jwk.source.ImmutableSecret<>(key()));
  }

  @Bean
  JwtDecoder jwtDecoder() {
    var decoder = NimbusJwtDecoder.withSecretKey(key()).macAlgorithm(MacAlgorithm.HS256).build();
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer(issuer),
        jwt -> jwt.getExpiresAt() != null && jwt.getSubject() != null && !jwt.getSubject().isBlank()
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"))));
    return decoder;
  }

  public AuthDto.TokenResponse issue(String username) {
    Instant now = Instant.now();
    var claims = JwtClaimsSet.builder().issuer(issuer).subject(username).issuedAt(now)
        .expiresAt(now.plusSeconds(LIFETIME_SECONDS)).build();
    String token = jwtEncoder().encode(JwtEncoderParameters.from(
        JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    return new AuthDto.TokenResponse(token, "Bearer", LIFETIME_SECONDS);
  }
}
