package com.fishcounter.backend.enums;

import lombok.Getter;

@Getter
public enum Difficulty {
  EASY(100, 2, 30, 5),
  MEDIUM(150, 3, 20, 3),
  HARD(200, 4, 15, 2),
  HARDEST(300, 5, 10, 1);
  private final int basePoints, lifeDivisor, startingTimerSeconds, minimumTimerSeconds;

  Difficulty(int basePoints, int lifeDivisor, int startingTimerSeconds, int minimumTimerSeconds) {
    this.basePoints = basePoints;
    this.lifeDivisor = lifeDivisor;
    this.startingTimerSeconds = startingTimerSeconds;
    this.minimumTimerSeconds = minimumTimerSeconds;
  }
}
