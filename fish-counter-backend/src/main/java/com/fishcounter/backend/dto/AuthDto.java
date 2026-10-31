package com.fishcounter.backend.dto;

import jakarta.validation.constraints.*;

public final class AuthDto {
  private AuthDto() {}

  public record RegisterRequest(
      @NotBlank @Size(max = 50) String username,
      @NotBlank @Size(min = 8, max = 72) String password) {}

  public record LoginRequest(
      @NotBlank @Size(max = 50) String username, @NotBlank @Size(max = 72) String password) {}

  public record UserResponse(Long id, String username, String role) {}
  public record TokenResponse(String accessToken, String tokenType, long expiresIn) {}
}
