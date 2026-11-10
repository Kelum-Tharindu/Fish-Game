package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.repository.UserRepository;
import com.fishcounter.backend.security.GoogleTokenVerifier.GoogleIdentity;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Base64;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  private static final int USERNAME_MAX = 50;
  private static final int PICTURE_URL_MAX = 512;
  private final SecureRandom random = new SecureRandom();
  private final UserRepository users;
  private final PasswordEncoder encoder;

  public AuthService(UserRepository users, PasswordEncoder encoder) {
    this.users = users;
    this.encoder = encoder;
  }

  @Transactional
  public AuthDto.UserResponse register(AuthDto.RegisterRequest request) {
    if (request.password().getBytes(StandardCharsets.UTF_8).length > 72)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password exceeds 72 UTF-8 bytes");
    if (users.existsByUsername(request.username()))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
    User user = new User();
    user.setUsername(request.username());
    user.setDisplayName(request.username());
    user.setPasswordHash(encoder.encode(request.password()));
    try {
      users.saveAndFlush(user);
    } catch (DataIntegrityViolationException ex) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
    }
    return UserMapper.toResponse(user);
  }

  /**
   * Finds the player for a verified Google identity, creating the account on first sign-in.
   * Existing password accounts are never linked automatically by e-mail address.
   */
  @Transactional
  public AuthDto.UserResponse loginWithGoogle(GoogleIdentity identity) {
    User user = users.findByGoogleSub(identity.subject()).orElse(null);
    if (user == null) {
      user = new User();
      user.setUsername(uniqueUsername(identity));
      user.setDisplayName(initialDisplayName(identity, user.getUsername()));
      // Google players have no password: store a random one nobody knows, so the
      // password login endpoint can never succeed for this account.
      user.setPasswordHash(encoder.encode(randomSecret()));
      user.setGoogleSub(identity.subject());
    }
    user.setEmail(truncate(identity.email(), 254));
    user.setPictureUrl(safePictureUrl(identity.pictureUrl()));
    try {
      users.saveAndFlush(user);
    } catch (DataIntegrityViolationException ex) {
      // e.g. the same Google account signing in twice at the same instant
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Could not finish Google sign-in, please try again");
    }
    return UserMapper.toResponse(user);
  }

  @Transactional(readOnly = true)
  public AuthDto.UserResponse getCurrentUser(String username) {
    return UserMapper.toResponse(
        users
            .findByUsername(username)
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found")));
  }

  /** Lower-case [a-z0-9_] name from the Google name, made unique with a numeric suffix. */
  private String uniqueUsername(GoogleIdentity identity) {
    String base = slug(identity.name());
    if (base.length() < 3) base = slug(localPart(identity.email()));
    if (base.length() < 3) base = "player";
    base = base.substring(0, Math.min(base.length(), 30));
    String candidate = base;
    for (int attempt = 0; attempt < 20 && users.existsByUsername(candidate); attempt++) {
      candidate = base + "_" + (1000 + random.nextInt(9000));
    }
    if (users.existsByUsername(candidate)) candidate = base + "_" + randomSecret().substring(0, 12);
    return candidate.substring(0, Math.min(candidate.length(), USERNAME_MAX));
  }

  private static String slug(String value) {
    if (value == null) return "";
    String ascii =
        Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    return ascii.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
  }

  private static String localPart(String email) {
    if (email == null) return "";
    int at = email.indexOf('@');
    return at > 0 ? email.substring(0, at) : email;
  }

  private static String initialDisplayName(GoogleIdentity identity, String fallback) {
    String name = identity.name() == null ? "" : identity.name().replaceAll("\\p{Cntrl}", "").trim();
    return name.isEmpty() ? fallback : truncate(name, 50);
  }

  /** Only https URLs of sane length are stored: the value ends up in an {@code <img src>}. */
  private static String safePictureUrl(String url) {
    if (url == null || url.length() > PICTURE_URL_MAX || !url.startsWith("https://")) return null;
    return url;
  }

  private static String truncate(String value, int max) {
    return value == null || value.length() <= max ? value : value.substring(0, max);
  }

  private String randomSecret() {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
