package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.PlayerProgress;
import com.fishcounter.backend.enums.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

public interface PlayerProgressRepository extends JpaRepository<PlayerProgress, Long> {
  Optional<PlayerProgress> findByUserIdAndDifficulty(Long userId, Difficulty difficulty);

  List<PlayerProgress> findAllByUserId(Long userId);

  Page<PlayerProgress> findByDifficultyOrderByTotalScoreDescUserIdAsc(
      Difficulty difficulty, Pageable pageable);
}
