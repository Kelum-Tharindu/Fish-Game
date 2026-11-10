package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.ProgressDto;
import com.fishcounter.backend.entity.*;
import com.fishcounter.backend.enums.*;
import com.fishcounter.backend.repository.*;
import java.time.Instant;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class LeaderboardService {
  private final PlayerProgressRepository progress;
  private final LevelAttemptRepository attempts;
  private final UserRepository users;

  public LeaderboardService(
      PlayerProgressRepository progress, LevelAttemptRepository attempts, UserRepository users) {
    this.progress = progress;
    this.attempts = attempts;
    this.users = users;
  }

  @Transactional(readOnly = true)
  public ProgressDto.LeaderboardResponse getLeaderboard(Difficulty difficulty, Pageable pageable) {
    var page = progress.findByDifficultyOrderByTotalScoreDescUserIdAsc(difficulty, pageable);
    var list = new java.util.ArrayList<ProgressDto.LeaderboardEntryResponse>();
    long rank = page.getPageable().getOffset() + 1;
    for (var p : page)
      list.add(
          new ProgressDto.LeaderboardEntryResponse(
              rank++,
              p.getUser().getUsername(),
              UserMapper.displayName(p.getUser()),
              p.getHighestLevel(),
              p.getTotalScore()));
    return new ProgressDto.LeaderboardResponse(
        difficulty, list, page.getNumber(), page.getTotalPages(), page.getTotalElements());
  }

  @Transactional(readOnly = true)
  public ProgressDto.PlayerProfileResponse getProfile(String username) {
    var user =
        users
            .findByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    var values =
        progress.findAllByUserId(user.getId()).stream()
            .map(
                p ->
                    new ProgressDto.DifficultyProgressResponse(
                        p.getDifficulty(), p.getHighestLevel(), p.getTotalScore()))
            .toList();
    var history =
        attempts.findByUserIdOrderByStartedAtDescIdDesc(user.getId()).stream()
            .map(
                a ->
                    new ProgressDto.LevelHistoryResponse(
                        a.getDifficulty(),
                        a.getLevelNo(),
                        a.getStatus(),
                        a.getLivesLost(),
                        a.getLevelScore(),
                        a.getStartedAt(),
                        a.getEndedAt()))
            .toList();
    return new ProgressDto.PlayerProfileResponse(
        user.getId(),
        user.getUsername(),
        UserMapper.displayName(user),
        user.getEmail(),
        UserMapper.avatar(user),
        user.getGoogleSub() != null,
        values,
        history);
  }

  @Transactional
  public void recordCompletedLevel(LevelAttempt attempt) {
    var previous =
        attempts.findByUserIdAndDifficultyAndLevelNoAndStatus(
            attempt.getUser().getId(),
            attempt.getDifficulty(),
            attempt.getLevelNo(),
            GameStatus.COMPLETED);
    if (previous.stream().anyMatch(a -> !a.getId().equals(attempt.getId()))) return;
    var p =
        progress
            .findByUserIdAndDifficulty(attempt.getUser().getId(), attempt.getDifficulty())
            .orElseGet(
                () -> {
                  var n = new PlayerProgress();
                  n.setUser(attempt.getUser());
                  n.setDifficulty(attempt.getDifficulty());
                  return n;
                });
    if (p.getHighestLevel() >= attempt.getLevelNo()) return;
    p.setHighestLevel(attempt.getLevelNo());
    p.setTotalScore(Math.addExact(p.getTotalScore(), attempt.getLevelScore().longValueExact()));
    p.setUpdatedAt(Instant.now());
    progress.save(p);
  }
}
