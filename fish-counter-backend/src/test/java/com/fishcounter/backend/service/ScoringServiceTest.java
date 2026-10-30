package com.fishcounter.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import com.fishcounter.backend.enums.Difficulty;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class ScoringServiceTest {
  private final ScoringService s = new ScoringService();

  @Test
  void livesUseHalfUp() {
    assertEquals(2, s.calculateInitialLives(Difficulty.EASY, 3));
    assertEquals(2, s.calculateInitialLives(Difficulty.MEDIUM, 5));
    assertEquals(3, s.calculateInitialLives(Difficulty.HARD, 10));
    assertEquals(4, s.calculateInitialLives(Difficulty.HARDEST, 20));
    for (var d : Difficulty.values()) assertEquals(1, s.calculateInitialLives(d, 1));
  }

  @Test
  void timersReduceAndRespectMinimum() {
    assertEquals(30, s.calculateRoundTime(Difficulty.EASY, 1));
    assertEquals(15, s.calculateRoundTime(Difficulty.EASY, 11));
    assertEquals(8, s.calculateRoundTime(Difficulty.EASY, 25));
    assertEquals(5, s.calculateRoundTime(Difficulty.MEDIUM, 21));
    assertEquals(8, s.calculateRoundTime(Difficulty.HARD, 11));
    assertEquals(1, s.calculateRoundTime(Difficulty.HARDEST, 31));
    for (var d : Difficulty.values())
      assertEquals(d.getMinimumTimerSeconds(), s.calculateRoundTime(d, Integer.MAX_VALUE));
  }

  @Test
  void scoringExamplesAndBounds() {
    assertEquals(120, s.calculateBasePoints(Difficulty.EASY, 3));
    assertEquals(160, s.calculateBasePoints(Difficulty.MEDIUM, 2));
    assertEquals(
        0,
        new BigDecimal("240").compareTo(s.calculateRoundScore(Difficulty.EASY, 3, 10000, 10000)));
    assertEquals(
        0, new BigDecimal("120").compareTo(s.calculateRoundScore(Difficulty.EASY, 3, -1, 10000)));
    assertEquals(902, s.calculateLevelScore(new BigDecimal("564"), s.calculateAccuracy(3, 2)));
    assertEquals(1040, s.calculateLevelScore(new BigDecimal("520"), s.calculateAccuracy(2, 0)));
  }

  @Test
  void allQuestions() {
    assertEquals(5, s.calculateExpectedAnswer(Difficulty.EASY, 5, 3));
    assertEquals(8, s.calculateExpectedAnswer(Difficulty.MEDIUM, 5, 3));
    assertEquals(2, s.calculateExpectedAnswer(Difficulty.HARD, 3, 5));
    assertEquals(15, s.calculateExpectedAnswer(Difficulty.HARDEST, 5, 3));
  }
}
