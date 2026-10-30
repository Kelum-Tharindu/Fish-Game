package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.RoundAttempt;
import com.fishcounter.backend.enums.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

public interface RoundAttemptRepository extends JpaRepository<RoundAttempt, Long> {
  List<RoundAttempt> findByLevelAttemptIdOrderByRoundNoAsc(Long levelAttemptId);

  long countByLevelAttemptId(Long levelAttemptId);
}
