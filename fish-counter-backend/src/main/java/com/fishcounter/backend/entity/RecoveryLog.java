package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "recovery_log")
@Getter
@Setter
@NoArgsConstructor
public class RecoveryLog {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "level_attempt_id", nullable = false)
  private LevelAttempt levelAttempt;

  @Column(name = "round_no", nullable = false)
  private int roundNo;

  @Column(name = "used_at", nullable = false)
  private Instant usedAt;
}
