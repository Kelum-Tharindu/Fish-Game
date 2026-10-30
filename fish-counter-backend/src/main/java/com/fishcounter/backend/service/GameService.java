package com.fishcounter.backend.service;

import com.fishcounter.backend.client.*;
import com.fishcounter.backend.client.PuzzleStore.Type;
import com.fishcounter.backend.dto.GameDto;
import com.fishcounter.backend.entity.*;
import com.fishcounter.backend.enums.GameStatus;
import com.fishcounter.backend.repository.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GameService {
  private final UserRepository users;
  private final PlayerProgressRepository progress;
  private final LevelAttemptRepository attempts;
  private final RoundAttemptRepository rounds;
  private final GameCheckpointRepository checkpoints;
  private final CheckpointService checkpointService;
  private final ScoringService scoring;
  private final LeaderboardService leaderboard;
  private final FishApiClient fish;
  private final PuzzleStore store;
  private final TransactionTemplate transactions;

  public GameService(
      UserRepository users,
      PlayerProgressRepository progress,
      LevelAttemptRepository attempts,
      RoundAttemptRepository rounds,
      GameCheckpointRepository checkpoints,
      CheckpointService checkpointService,
      ScoringService scoring,
      LeaderboardService leaderboard,
      FishApiClient fish,
      PuzzleStore store,
      TransactionTemplate transactions) {
    this.users = users;
    this.progress = progress;
    this.attempts = attempts;
    this.rounds = rounds;
    this.checkpoints = checkpoints;
    this.checkpointService = checkpointService;
    this.scoring = scoring;
    this.leaderboard = leaderboard;
    this.fish = fish;
    this.store = store;
    this.transactions = transactions;
  }

  private User user(String username) {
    return users
        .findByUsername(username)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
  }

  private ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  @Transactional
  public GameDto.GameStateResponse startGame(String username, GameDto.StartGameRequest request) {
    User u =
        users
            .findForUpdateByUsername(username)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    if (checkpoints.existsByUserId(u.getId())) throw conflict("An active game already exists");
    int unlocked =
        progress
            .findByUserIdAndDifficulty(u.getId(), request.difficulty())
            .map(p -> p.getHighestLevel() + 1)
            .orElse(1);
    int level = request.level() == null ? unlocked : request.level();
    if (level < 1 || level > unlocked) throw conflict("Level is locked");
    LevelAttempt attempt = newAttempt(u, request.difficulty(), level);
    var checkpoint = new GameCheckpoint();
    checkpoint.setUser(u);
    checkpoint.setLevelAttempt(attempt);
    checkpoint.setRoundNo(1);
    checkpoint.setLivesLeft(attempt.getLivesLeft());
    checkpoint.setLivesLost(0);
    checkpoint.setRunningScore(BigDecimal.ZERO);
    checkpointService.save(checkpoint);
    return state(checkpoint);
  }

  private LevelAttempt newAttempt(
      User u, com.fishcounter.backend.enums.Difficulty difficulty, int level) {
    var a = new LevelAttempt();
    a.setUser(u);
    a.setDifficulty(difficulty);
    a.setLevelNo(level);
    a.setLivesLeft(scoring.calculateInitialLives(difficulty, level));
    a.setLivesLost(0);
    a.setLevelScore(BigDecimal.ZERO);
    a.setStatus(GameStatus.IN_PROGRESS);
    a.setStartedAt(Instant.now());
    return attempts.save(a);
  }

  private GameDto.GameStateResponse state(GameCheckpoint c) {
    var a = c.getLevelAttempt();
    return new GameDto.GameStateResponse(
        a.getDifficulty(),
        a.getLevelNo(),
        c.getRoundNo(),
        a.getLevelNo(),
        c.getLivesLeft(),
        c.getLivesLost(),
        c.getRunningScore(),
        c.getRoundDeadlineAt(),
        c.getLivesLeft() == 0 ? "RECOVERY_REQUIRED" : "IN_PROGRESS",
        c.getLivesLeft() == 0);
  }

  private String question(com.fishcounter.backend.enums.Difficulty difficulty) {
    return switch (difficulty) {
      case EASY -> "How many fish are there?";
      case MEDIUM -> "How many fish and chests are there in total?";
      case HARD -> "What is the absolute difference between fish and chests?";
      case HARDEST -> "What is the product of fish and chests?";
    };
  }

  private void loseLife(GameCheckpoint c) {
    if (c.getLivesLeft() <= 0) throw conflict("Recovery required");
    c.setLivesLeft(c.getLivesLeft() - 1);
    c.setLivesLost(c.getLivesLost() + 1);
    c.setRoundDeadlineAt(null);
    var a = c.getLevelAttempt();
    a.setLivesLeft(c.getLivesLeft());
    a.setLivesLost(c.getLivesLost());
    store.invalidate(c.getUser().getId(), a.getId());
    checkpointService.save(c);
  }

  @Transactional
  public GameDto.GameStateResponse resumeGame(String username) {
    var c = checkpointService.lock(user(username).getId());
    if (c.getLivesLeft() > 0
        && c.getRoundDeadlineAt() != null
        && !c.getRoundDeadlineAt().isAfter(Instant.now())) loseLife(c);
    return state(c);
  }

  @Transactional
  public GameDto.GameStateResponse timeout(String username, GameDto.TimeoutRequest request) {
    var c = checkpointService.lock(user(username).getId());
    if (c.getRoundDeadlineAt() == null || !c.getRoundDeadlineAt().equals(request.deadlineAt()))
      throw conflict("Round deadline no longer active");
    if (c.getRoundDeadlineAt().isAfter(Instant.now())) throw conflict("Round has not expired");
    loseLife(c);
    return state(c);
  }

  public GameDto.RoundResponse getCurrentRound(String username) {
    record Snapshot(
        long userId,
        long attemptId,
        int round,
        Instant deadline,
        com.fishcounter.backend.enums.Difficulty difficulty) {}
    Snapshot snap =
        transactions.execute(
            status -> {
              var c = checkpointService.lock(user(username).getId());
              if (c.getLivesLeft() == 0) throw conflict("Recovery required");
              if (c.getRoundDeadlineAt() != null
                  && !c.getRoundDeadlineAt().isAfter(Instant.now())) {
                loseLife(c);
                return null;
              }
              return new Snapshot(
                  c.getUser().getId(),
                  c.getLevelAttempt().getId(),
                  c.getRoundNo(),
                  c.getRoundDeadlineAt(),
                  c.getLevelAttempt().getDifficulty());
            });
    if (snap == null) throw conflict("Round timed out; retrieve the updated game state");
    var existing =
        store.find(snap.userId(), snap.attemptId(), snap.round(), Type.FISH, snap.deadline());
    if (existing.isPresent() && snap.deadline() != null) {
      var e = existing.get();
      return new GameDto.RoundResponse(
          e.challenge().image(), question(snap.difficulty()), e.token(), e.challenge().expiresAt());
    }
    var puzzle = fish.fetchPuzzle();
    GameDto.RoundResponse result =
        transactions.execute(
            status -> {
              var c = checkpointService.lock(snap.userId());
              var a = c.getLevelAttempt();
              if (a.getId() != snap.attemptId()
                  || c.getRoundNo() != snap.round()
                  || c.getLivesLeft() == 0
                  || !Objects.equals(c.getRoundDeadlineAt(), snap.deadline()))
                throw conflict("Game changed while loading puzzle");
              var found =
                  store.find(
                      snap.userId(), snap.attemptId(), snap.round(), Type.FISH, snap.deadline());
              if (found.isPresent() && snap.deadline() != null) {
                var e = found.get();
                return new GameDto.RoundResponse(
                    e.challenge().image(),
                    question(snap.difficulty()),
                    e.token(),
                    e.challenge().expiresAt());
              }
              Instant now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
              Instant deadline = c.getRoundDeadlineAt();
              if (deadline != null && !deadline.isAfter(now)) {
                loseLife(c);
                return null;
              }
              if (deadline == null) {
                deadline =
                    now.plusSeconds(scoring.calculateRoundTime(a.getDifficulty(), a.getLevelNo()));
                c.setRoundDeadlineAt(deadline);
                checkpointService.save(c);
              }
              int answer =
                  scoring.calculateExpectedAnswer(
                      a.getDifficulty(), puzzle.solution(), puzzle.secondOperand());
              String token =
                  store.put(
                      new PuzzleStore.Challenge(
                          snap.userId(),
                          snap.attemptId(),
                          snap.round(),
                          Type.FISH,
                          answer,
                          deadline,
                          puzzle.image()));
              return new GameDto.RoundResponse(
                  puzzle.image(), question(snap.difficulty()), token, deadline);
            });
    if (result == null) throw conflict("Round timed out; retrieve the updated game state");
    return result;
  }

  @Transactional
  public GameDto.AnswerResponse submitAnswer(String username, GameDto.SubmitAnswerRequest request) {
    var c = checkpointService.lock(user(username).getId());
    var a = c.getLevelAttempt();
    if (c.getLivesLeft() <= 0) throw conflict("Recovery required");
    if (c.getRoundDeadlineAt() == null || !c.getRoundDeadlineAt().isAfter(Instant.now()))
      throw conflict("Round expired; process timeout");
    var challenge =
        store
            .consume(
                request.challengeToken(), c.getUser().getId(), a.getId(), c.getRoundNo(), Type.FISH)
            .orElseThrow(() -> conflict("Invalid or consumed challenge"));
    if (!challenge.expiresAt().equals(c.getRoundDeadlineAt()))
      throw conflict("Challenge no longer active");
    if (request.answer() != challenge.answer()) {
      loseLife(c);
      return new GameDto.AnswerResponse(false, BigDecimal.ZERO, state(c), null);
    }
    Instant now = Instant.now();
    if (!c.getRoundDeadlineAt().isAfter(now)) throw conflict("Round expired; process timeout");
    long allowed = scoring.calculateRoundTime(a.getDifficulty(), a.getLevelNo()) * 1000L;
    long remaining = Math.max(0, Duration.between(now, c.getRoundDeadlineAt()).toMillis());
    BigDecimal points =
        scoring
            .calculateRoundScore(a.getDifficulty(), a.getLevelNo(), remaining, allowed)
            .setScale(12, RoundingMode.HALF_UP);
    var round = new RoundAttempt();
    round.setLevelAttempt(a);
    round.setRoundNo(c.getRoundNo());
    round.setLivesLost(
        c.getLivesLost()
            - rounds.findByLevelAttemptIdOrderByRoundNoAsc(a.getId()).stream()
                .mapToInt(RoundAttempt::getLivesLost)
                .sum());
    round.setTimeTaken(BigDecimal.valueOf(allowed - Math.min(allowed, remaining), 3));
    round.setPointsAwarded(points);
    rounds.save(round);
    c.setRunningScore(c.getRunningScore().add(points));
    c.setRoundDeadlineAt(null);
    if (c.getRoundNo() < a.getLevelNo()) {
      c.setRoundNo(c.getRoundNo() + 1);
      checkpointService.save(c);
      return new GameDto.AnswerResponse(true, points, state(c), null);
    }
    var completed = completeLevel(c);
    return new GameDto.AnswerResponse(true, points, state(c), completed);
  }

  private GameDto.LevelCompletedResponse completeLevel(GameCheckpoint c) {
    var a = c.getLevelAttempt();
    Instant lastCompleted =
        attempts
            .findByUserIdAndDifficultyAndLevelNoAndStatus(
                c.getUser().getId(), a.getDifficulty(), a.getLevelNo(), GameStatus.COMPLETED)
            .stream()
            .map(LevelAttempt::getEndedAt)
            .filter(Objects::nonNull)
            .max(Comparator.naturalOrder())
            .orElse(Instant.EPOCH);
    int prior =
        attempts
            .findByUserIdAndDifficultyAndLevelNoAndStatus(
                c.getUser().getId(), a.getDifficulty(), a.getLevelNo(), GameStatus.FAILED)
            .stream()
            .filter(
                x ->
                    x.getStartedAt().isBefore(a.getStartedAt())
                        && x.getStartedAt().isAfter(lastCompleted))
            .mapToInt(LevelAttempt::getLivesLost)
            .sum();
    long score =
        scoring.calculateLevelScore(
            c.getRunningScore(),
            scoring.calculateAccuracy(a.getLevelNo(), Math.addExact(prior, c.getLivesLost())));
    a.setLevelScore(BigDecimal.valueOf(score));
    a.setStatus(GameStatus.COMPLETED);
    a.setEndedAt(Instant.now());
    attempts.saveAndFlush(a);
    leaderboard.recordCompletedLevel(a);
    int next = Math.addExact(a.getLevelNo(), 1);
    var nextAttempt = newAttempt(c.getUser(), a.getDifficulty(), next);
    c.setLevelAttempt(nextAttempt);
    c.setRoundNo(1);
    c.setLivesLeft(nextAttempt.getLivesLeft());
    c.setLivesLost(0);
    c.setRunningScore(BigDecimal.ZERO);
    c.setRoundDeadlineAt(null);
    checkpointService.save(c);
    return new GameDto.LevelCompletedResponse(a.getLevelNo(), BigDecimal.valueOf(score), next);
  }

  @Transactional
  public GameDto.GameStateResponse restartLevel(String username) {
    var c = checkpointService.lock(user(username).getId());
    if (c.getLivesLeft() != 0)
      throw conflict("Restart is only available when recovery is required");
    var old = c.getLevelAttempt();
    old.setStatus(GameStatus.FAILED);
    old.setEndedAt(Instant.now());
    attempts.save(old);
    store.invalidate(c.getUser().getId(), old.getId());
    var next = newAttempt(c.getUser(), old.getDifficulty(), old.getLevelNo());
    c.setLevelAttempt(next);
    c.setRoundNo(1);
    c.setLivesLeft(next.getLivesLeft());
    c.setLivesLost(0);
    c.setRunningScore(BigDecimal.ZERO);
    c.setRoundDeadlineAt(null);
    checkpointService.save(c);
    return state(c);
  }

  @Transactional
  public void abandonGame(String username) {
    var c = checkpointService.lock(user(username).getId());
    var attempt = c.getLevelAttempt();
    attempt.setStatus(GameStatus.FAILED);
    attempt.setEndedAt(Instant.now());
    store.invalidate(c.getUser().getId(), attempt.getId());
    checkpointService.delete(c);
  }
}
