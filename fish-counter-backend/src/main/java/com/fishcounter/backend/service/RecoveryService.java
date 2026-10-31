package com.fishcounter.backend.service;

import com.fishcounter.backend.client.*;
import com.fishcounter.backend.client.PuzzleStore.Type;
import com.fishcounter.backend.dto.RecoveryDto;
import com.fishcounter.backend.entity.RecoveryLog;
import com.fishcounter.backend.repository.*;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RecoveryService {
  private final UserRepository users;
  private final CheckpointService checkpoints;
  private final RecoveryLogRepository logs;
  private final BananaApiClient banana;
  private final PuzzleStore store;
  private final TransactionTemplate transactions;

  public RecoveryService(
      UserRepository users,
      CheckpointService checkpoints,
      RecoveryLogRepository logs,
      BananaApiClient banana,
      PuzzleStore store,
      TransactionTemplate transactions) {
    this.users = users;
    this.checkpoints = checkpoints;
    this.logs = logs;
    this.banana = banana;
    this.store = store;
    this.transactions = transactions;
  }

  private long userId(String username) {
    return users
        .findByUsername(username)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"))
        .getId();
  }

  private ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  public RecoveryDto.RecoveryPuzzleResponse getRecoveryPuzzle(String username) {
    record Snapshot(long userId, long attemptId, int round) {}
    var snap =
        transactions.execute(
            status -> {
              var c = checkpoints.lock(userId(username));
              if (c.getLivesLeft() != 0) throw conflict("Recovery is not needed");
              return new Snapshot(c.getUser().getId(), c.getLevelAttempt().getId(), c.getRoundNo());
            });
    var existing = store.find(snap.userId(), snap.attemptId(), snap.round(), Type.BANANA, null);
    if (existing.isPresent()) {
      var e = existing.get();
      return new RecoveryDto.RecoveryPuzzleResponse(
          e.challenge().image(), e.token(), e.challenge().expiresAt());
    }
    var puzzle = banana.fetchPuzzle();
    return transactions.execute(
        status -> {
          var c = checkpoints.lock(snap.userId());
          if (c.getLivesLeft() != 0
              || c.getLevelAttempt().getId() != snap.attemptId()
              || c.getRoundNo() != snap.round())
            throw conflict("Game changed while loading recovery puzzle");
          var found = store.find(snap.userId(), snap.attemptId(), snap.round(), Type.BANANA, null);
          if (found.isPresent()) {
            var e = found.get();
            return new RecoveryDto.RecoveryPuzzleResponse(
                e.challenge().image(), e.token(), e.challenge().expiresAt());
          }
          var deadline = Instant.now().plusSeconds(60);
          var token =
              store.put(
                  new PuzzleStore.Challenge(
                      snap.userId(),
                      snap.attemptId(),
                      snap.round(),
                      Type.BANANA,
                      puzzle.solution(),
                      deadline,
                      puzzle.image()));
          return new RecoveryDto.RecoveryPuzzleResponse(puzzle.image(), token, deadline);
        });
  }

  @Transactional
  public RecoveryDto.RecoveryResultResponse submitRecoveryAnswer(
      String username, RecoveryDto.RecoveryAnswerRequest request) {
    var c = checkpoints.lock(userId(username));
    if (c.getLivesLeft() != 0) throw conflict("Recovery is not needed");
    var challenge =
        store
            .consume(
                request.challengeToken(),
                c.getUser().getId(),
                c.getLevelAttempt().getId(),
                c.getRoundNo(),
                Type.BANANA)
            .orElseThrow(() -> conflict("Invalid or consumed challenge"));
    boolean correct = challenge.answer() == request.answerValue();
    if (correct) {
      c.setLivesLeft(1);
      c.getLevelAttempt().setLivesLeft(1);
      c.setRoundDeadlineAt(null);
      var log = new RecoveryLog();
      log.setLevelAttempt(c.getLevelAttempt());
      log.setRoundNo(c.getRoundNo());
      log.setUsedAt(Instant.now());
      logs.save(log);
      checkpoints.save(c);
      store.invalidate(c.getUser().getId(), c.getLevelAttempt().getId());
    }
    return new RecoveryDto.RecoveryResultResponse(correct, c.getLivesLeft(), !correct);
  }
}
