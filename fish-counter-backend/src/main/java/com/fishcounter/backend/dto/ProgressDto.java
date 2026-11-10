package com.fishcounter.backend.dto;

import com.fishcounter.backend.enums.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ProgressDto {
  private ProgressDto() {}

  public record PlayerProfileResponse(
      Long id,
      String username,
      String displayName,
      String email,
      String avatar,
      boolean googleAccount,
      List<DifficultyProgressResponse> progress,
      List<LevelHistoryResponse> history) {}

  /** Editable profile fields. The username is deliberately not editable (it is the token subject). */
  public record ProfileUpdateRequest(@NotBlank @Size(max = 50) String displayName) {}

  public record DifficultyProgressResponse(
      Difficulty difficulty, int highestLevel, long totalScore) {}

  public record LeaderboardEntryResponse(
      long rank, String username, String displayName, int highestLevel, long totalScore) {}

  public record LeaderboardResponse(
      Difficulty difficulty,
      List<LeaderboardEntryResponse> entries,
      int page,
      int totalPages,
      long totalEntries) {}

  public record LevelHistoryResponse(
      Difficulty difficulty,
      int level,
      GameStatus status,
      int livesLost,
      BigDecimal score,
      Instant startedAt,
      Instant endedAt) {}
}
