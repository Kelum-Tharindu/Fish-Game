package com.fishcounter.backend.dto;

import com.fishcounter.backend.enums.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ProgressDto {
  private ProgressDto() {}

  public record PlayerProfileResponse(
      Long id,
      String username,
      List<DifficultyProgressResponse> progress,
      List<LevelHistoryResponse> history) {}

  public record DifficultyProgressResponse(
      Difficulty difficulty, int highestLevel, long totalScore) {}

  public record LeaderboardEntryResponse(
      long rank, String username, int highestLevel, long totalScore) {}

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
