package com.fishcounter.backend.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;

public final class RecoveryDto {
  private RecoveryDto() {}

  public record RecoveryPuzzleResponse(String image, String challengeToken, Instant deadlineAt) {}

  public record RecoveryAnswerRequest(@NotBlank String challengeToken, @NotNull Integer answer) {}

  public record RecoveryResultResponse(
      boolean correct, int remainingLives, boolean recoveryRequired) {}
}
