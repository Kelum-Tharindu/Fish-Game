package com.fishcounter.backend.service;

import com.fishcounter.backend.enums.Difficulty;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Service;

@Service
public class ScoringService {
  private static final int SCALE = 12;

  private void validate(Difficulty difficulty, int level) {
    if (difficulty == null || level < 1)
      throw new IllegalArgumentException("Invalid difficulty or level");
  }

  public int calculateInitialLives(Difficulty difficulty, int level) {
    validate(difficulty, level);
    return Math.max(
        1,
        BigDecimal.valueOf(level)
            .divide(BigDecimal.valueOf(difficulty.getLifeDivisor()), 0, RoundingMode.HALF_UP)
            .intValueExact());
  }

  public int calculateRoundTime(Difficulty difficulty, int level) {
    validate(difficulty, level);
    int block = (level - 1) / 10;
    if (block >= 31) return difficulty.getMinimumTimerSeconds();
    int rounded =
        BigDecimal.valueOf(difficulty.getStartingTimerSeconds())
            .divide(BigDecimal.valueOf(1L << block), 0, RoundingMode.HALF_UP)
            .intValueExact();
    return Math.max(difficulty.getMinimumTimerSeconds(), rounded);
  }

  public int calculateExpectedAnswer(Difficulty difficulty, int fish, int chests) {
    if (difficulty == null || fish < 0 || chests < 0)
      throw new IllegalArgumentException("Invalid puzzle counts");
    return switch (difficulty) {
      case EASY -> fish;
      case MEDIUM -> Math.addExact(fish, chests);
      case HARD -> Math.abs(fish - chests);
      case HARDEST -> Math.multiplyExact(fish, chests);
    };
  }

  public int calculateBasePoints(Difficulty difficulty, int level) {
    validate(difficulty, level);
    return Math.addExact(difficulty.getBasePoints(), Math.multiplyExact(10, level - 1));
  }

  public BigDecimal calculateRoundScore(
      Difficulty difficulty, int level, long remainingMillis, long allowedMillis) {
    if (allowedMillis <= 0) throw new IllegalArgumentException("Allowed time must be positive");
    long remaining = Math.max(0, Math.min(remainingMillis, allowedMillis));
    BigDecimal base = BigDecimal.valueOf(calculateBasePoints(difficulty, level));
    return base.add(
        base.multiply(BigDecimal.valueOf(remaining))
            .divide(BigDecimal.valueOf(allowedMillis), SCALE, RoundingMode.HALF_UP));
  }

  public BigDecimal calculateAccuracy(int completedRounds, int totalLivesLost) {
    if (completedRounds < 0 || totalLivesLost < 0)
      throw new IllegalArgumentException("Counts cannot be negative");
    long total = (long) completedRounds + totalLivesLost;
    return total == 0
        ? BigDecimal.ZERO
        : BigDecimal.valueOf(completedRounds)
            .divide(BigDecimal.valueOf(total), SCALE, RoundingMode.HALF_UP);
  }

  public long calculateLevelScore(BigDecimal totalRoundPoints, BigDecimal accuracy) {
    if (totalRoundPoints == null
        || accuracy == null
        || totalRoundPoints.signum() < 0
        || accuracy.signum() < 0
        || accuracy.compareTo(BigDecimal.ONE) > 0)
      throw new IllegalArgumentException("Invalid score or accuracy");
    return totalRoundPoints
        .multiply(BigDecimal.ONE.add(accuracy))
        .setScale(0, RoundingMode.HALF_UP)
        .longValueExact();
  }
}
