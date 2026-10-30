package com.fishcounter.backend.dto;

import com.fishcounter.backend.enums.Difficulty;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;

public final class GameDto {
  private GameDto() {}

  public record StartGameRequest(@NotNull Difficulty difficulty, @Positive Integer level) {}

  public record TimeoutRequest(@NotNull Instant deadlineAt) {}

  public record SubmitAnswerRequest(@NotBlank String challengeToken, @NotNull Integer answer) {}

  public record RoundResponse(
      String image, String question, String challengeToken, Instant deadlineAt) {}

  public record AnswerResponse(
      boolean correct,
      BigDecimal pointsAwarded,
      GameStateResponse state,
      LevelCompletedResponse completedLevel) {}

  public record GameStateResponse(
      Difficulty difficulty,
      int currentLevel,
      int currentRound,
      int totalRounds,
      int remainingLives,
      int livesLost,
      BigDecimal currentScore,
      Instant deadlineAt,
      String status,
      boolean recoveryRequired) {}

  public record LevelCompletedResponse(int level, BigDecimal score, int nextLevel) {}
}
