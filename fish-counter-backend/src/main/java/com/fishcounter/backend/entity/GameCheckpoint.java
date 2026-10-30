package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "game_checkpoint",
    uniqueConstraints = @UniqueConstraint(name = "uk_checkpoint_user", columnNames = "user_id"))
@Getter
@Setter
@NoArgsConstructor
public class GameCheckpoint {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false)
  private User user;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "level_attempt_id", nullable = false)
  private LevelAttempt levelAttempt;

  @Column(name = "round_no", nullable = false)
  private int roundNo;

  @Column(name = "lives_left", nullable = false)
  private int livesLeft;

  @Column(name = "lives_lost", nullable = false)
  private int livesLost;

  @Column(name = "running_score", nullable = false, precision = 30, scale = 12)
  private BigDecimal runningScore;

  @Column(name = "saved_at", nullable = false)
  private Instant savedAt;

  @Column(name = "round_deadline_at")
  private Instant roundDeadlineAt;

  @Version
  @Column(nullable = false)
  private long version;
}
