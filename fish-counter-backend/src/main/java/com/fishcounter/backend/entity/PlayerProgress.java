package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "player_progress",
    uniqueConstraints =
        @UniqueConstraint(
            name = "uk_progress_user_difficulty",
            columnNames = {"user_id", "difficulty"}))
@Getter
@Setter
@NoArgsConstructor
public class PlayerProgress {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false)
  private User user;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 16)
  private Difficulty difficulty;

  @Column(name = "highest_level", nullable = false)
  private int highestLevel;

  @Column(name = "total_score", nullable = false)
  private long totalScore;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
