package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.entity.RefreshToken;
import com.fishcounter.backend.repository.RefreshTokenRepository;
import com.fishcounter.backend.repository.UserRepository;
import com.fishcounter.backend.security.JwtService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RefreshTokenService {
  private static final long REFRESH_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
  private final SecureRandom random = new SecureRandom();
  private final RefreshTokenRepository tokens;
  private final UserRepository users;
  private final JwtService jwt;

  public RefreshTokenService(RefreshTokenRepository tokens, UserRepository users, JwtService jwt) {
    this.tokens = tokens;
    this.users = users;
    this.jwt = jwt;
  }

  @Transactional
  public AuthDto.TokenResponse issueForUser(long userId, String username) {
    var record = new RefreshToken();
    record.setUserId(userId);
    return rotate(record, username);
  }

  @Transactional
  public AuthDto.TokenResponse refresh(String rawToken) {
    var record = tokens.findForUpdate(hash(rawToken))
        .filter(token -> token.getExpiresAt().isAfter(Instant.now()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token"));
    var user = users.findById(record.getUserId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token"));
    return rotate(record, user.getUsername());
  }

  private AuthDto.TokenResponse rotate(RefreshToken record, String username) {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    record.setTokenHash(hash(raw));
    record.setExpiresAt(Instant.now().plusSeconds(REFRESH_LIFETIME_SECONDS));
    tokens.save(record);
    return new AuthDto.TokenResponse(jwt.issue(username), raw, "Bearer",
        JwtService.LIFETIME_SECONDS, REFRESH_LIFETIME_SECONDS);
  }

  private String hash(String token) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
          .digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException(ex);
    }
  }
}
