package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "round_attempt",
    uniqueConstraints =
        @UniqueConstraint(
            name = "uk_round_attempt_number",
            columnNames = {"level_attempt_id", "round_no"}))
@Getter
@Setter
@NoArgsConstructor
public class RoundAttempt {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "level_attempt_id", nullable = false)
  private LevelAttempt levelAttempt;

  @Column(name = "round_no", nullable = false)
  private int roundNo;

  @Column(name = "lives_lost", nullable = false)
  private int livesLost;

  @Column(name = "time_taken", nullable = false, precision = 19, scale = 4)
  private BigDecimal timeTaken;

  @Column(name = "points_awarded", nullable = false, precision = 30, scale = 12)
  private BigDecimal pointsAwarded;
}
