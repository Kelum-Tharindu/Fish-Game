package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.repository.UserRepository;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Lets a player edit their own profile: display name and profile photo. */
@Service
public class ProfileService {
  /** The browser shrinks photos before upload, so this is generous. */
  public static final int MAX_AVATAR_BYTES = 256 * 1024;

  private final UserRepository users;

  public ProfileService(UserRepository users) {
    this.users = users;
  }

  @Transactional
  public AuthDto.UserResponse updateDisplayName(String username, String requested) {
    // Control characters and runs of whitespace collapse into single spaces.
    String name = requested == null ? "" : requested.replaceAll("[\\p{Cntrl}\\s]+", " ").trim();
    if (name.isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Display name must not be blank");
    if (name.length() > 50)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Display name has at most 50 characters");
    User user = find(username);
    user.setDisplayName(name);
    return UserMapper.toResponse(users.save(user));
  }

  @Transactional
  public AuthDto.UserResponse updateAvatar(String username, byte[] bytes) {
    if (bytes == null || bytes.length == 0)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No photo was uploaded");
    if (bytes.length > MAX_AVATAR_BYTES)
      throw new ResponseStatusException(
          HttpStatus.PAYLOAD_TOO_LARGE, "Photo is too large (256 KB at most)");
    String type = sniffImageType(bytes);
    if (type == null)
      throw new ResponseStatusException(
          HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Photo must be a PNG, JPEG or WebP image");
    User user = find(username);
    user.setAvatarData(bytes);
    user.setAvatarContentType(type);
    user.setAvatarUpdatedAt(Instant.now());
    return UserMapper.toResponse(users.save(user));
  }

  /** Removes the uploaded photo; the Google picture (if any) shows again. */
  @Transactional
  public AuthDto.UserResponse removeAvatar(String username) {
    User user = find(username);
    user.setAvatarData(null);
    user.setAvatarContentType(null);
    user.setAvatarUpdatedAt(Instant.now());
    return UserMapper.toResponse(users.save(user));
  }

  private User find(String username) {
    return users
        .findByUsername(username)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
  }

  /**
   * The type is decided from the file's own first bytes, never from the client's claimed content
   * type. SVG and GIF are intentionally not accepted.
   */
  static String sniffImageType(byte[] b) {
    if (b.length >= 8
        && (b[0] & 0xFF) == 0x89
        && b[1] == 'P'
        && b[2] == 'N'
        && b[3] == 'G'
        && b[4] == 0x0D
        && b[5] == 0x0A
        && b[6] == 0x1A
        && b[7] == 0x0A) return "image/png";
    if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF)
      return "image/jpeg";
    if (b.length >= 12
        && b[0] == 'R'
        && b[1] == 'I'
        && b[2] == 'F'
        && b[3] == 'F'
        && b[8] == 'W'
        && b[9] == 'E'
        && b[10] == 'B'
        && b[11] == 'P') return "image/webp";
    return null;
  }
}
