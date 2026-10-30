package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.RecoveryLog;
import com.fishcounter.backend.enums.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

public interface RecoveryLogRepository extends JpaRepository<RecoveryLog, Long> {
  List<RecoveryLog> findByLevelAttemptIdOrderByUsedAtAsc(Long levelAttemptId);

  long countByLevelAttemptId(Long levelAttemptId);
}
