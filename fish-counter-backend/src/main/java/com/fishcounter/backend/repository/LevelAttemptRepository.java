package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.LevelAttempt;
import com.fishcounter.backend.enums.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

public interface LevelAttemptRepository extends JpaRepository<LevelAttempt, Long> {
  List<LevelAttempt> findByUserIdAndDifficulty(Long userId, Difficulty difficulty);

  List<LevelAttempt> findByUserIdOrderByStartedAtDescIdDesc(Long userId);

  List<LevelAttempt> findByUserIdAndDifficultyAndLevelNoAndStatus(
      Long userId, Difficulty difficulty, int levelNo, GameStatus status);

  boolean existsByUserIdAndDifficultyAndLevelNoAndStatus(
      Long userId, Difficulty difficulty, int levelNo, GameStatus status);

  Optional<LevelAttempt> findByIdAndUserId(Long id, Long userId);
}
