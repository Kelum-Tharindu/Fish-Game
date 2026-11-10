package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.entity.User;
import java.util.Base64;

/** Turns a {@link User} row into the fields the API exposes about it. */
public final class UserMapper {
  private UserMapper() {}

  public static String displayName(User user) {
    String name = user.getDisplayName();
    return name == null || name.isBlank() ? user.getUsername() : name;
  }

  /** Uploaded photo as a data URL, else the Google picture URL, else null. */
  public static String avatar(User user) {
    if (user.getAvatarData() != null && user.getAvatarContentType() != null) {
      return "data:"
          + user.getAvatarContentType()
          + ";base64,"
          + Base64.getEncoder().encodeToString(user.getAvatarData());
    }
    return user.getPictureUrl();
  }

  public static AuthDto.UserResponse toResponse(User user) {
    return new AuthDto.UserResponse(
        user.getId(),
        user.getUsername(),
        user.getRole(),
        displayName(user),
        user.getEmail(),
        avatar(user),
        user.getGoogleSub() != null);
  }
}
