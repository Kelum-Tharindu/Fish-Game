package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "level_attempt")
@Getter
@Setter
@NoArgsConstructor
public class LevelAttempt {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false)
  private User user;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 16)
  private Difficulty difficulty;

  @Column(name = "level_no", nullable = false)
  private int levelNo;

  @Column(name = "lives_left", nullable = false)
  private int livesLeft;

  @Column(name = "lives_lost", nullable = false)
  private int livesLost;

  @Column(name = "level_score", nullable = false, precision = 19, scale = 4)
  private BigDecimal levelScore;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 16)
  private GameStatus status;

  @Column(name = "started_at", nullable = false)
  private Instant startedAt;

  @Column(name = "ended_at")
  private Instant endedAt;

  @Version
  @Column(nullable = false)
  private long version;
}
