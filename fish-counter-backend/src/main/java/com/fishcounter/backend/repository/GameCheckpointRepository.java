package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.GameCheckpoint;
import com.fishcounter.backend.enums.*;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface GameCheckpointRepository extends JpaRepository<GameCheckpoint, Long> {
  Optional<GameCheckpoint> findByUserId(Long userId);

  boolean existsByUserId(Long userId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from GameCheckpoint c where c.user.id = :userId")
  Optional<GameCheckpoint> findForUpdateByUserId(@Param("userId") Long userId);
}
