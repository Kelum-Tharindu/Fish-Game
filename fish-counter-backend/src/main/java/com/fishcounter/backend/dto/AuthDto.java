package com.fishcounter.backend.dto;

import jakarta.validation.constraints.*;

public final class AuthDto {
  private AuthDto() {}

  public record RegisterRequest(
      @NotBlank @Size(max = 50) String username,
      @NotBlank @Size(min = 8, max = 72) String password) {}

  public record LoginRequest(
      @NotBlank @Size(max = 50) String username, @NotBlank @Size(max = 72) String password) {}

  /** The ID token ("credential") returned by Google Identity Services in the browser. */
  public record GoogleLoginRequest(@NotBlank @Size(max = 8192) String credential) {}

  /**
   * The signed-in player. {@code avatar} is a data URL (uploaded photo) or an https URL (Google
   * picture), or null; {@code googleAccount} tells the UI how the player signs in.
   */
  public record UserResponse(
      Long id,
      String username,
      String role,
      String displayName,
      String email,
      String avatar,
      boolean googleAccount) {}

  public record RefreshRequest(@NotBlank @Size(max = 128) String refreshToken) {}
  public record TokenResponse(String accessToken, String refreshToken, String tokenType,
                              long expiresIn, long refreshExpiresIn) {}
  public record LoginResponse(Long id, String username, String role, String accessToken,
                              String refreshToken, String tokenType, long expiresIn,
                              long refreshExpiresIn) {}
}
