package com.fishcounter.backend.service;

import com.fishcounter.backend.entity.GameCheckpoint;
import com.fishcounter.backend.repository.GameCheckpointRepository;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CheckpointService {
  private final GameCheckpointRepository checkpoints;

  public CheckpointService(GameCheckpointRepository checkpoints) {
    this.checkpoints = checkpoints;
  }

  public GameCheckpoint lock(Long userId) {
    return checkpoints
        .findForUpdateByUserId(userId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No active game"));
  }

  public void delete(GameCheckpoint checkpoint) {
    checkpoints.delete(checkpoint);
  }

  public void save(GameCheckpoint checkpoint) {
    checkpoint.setSavedAt(Instant.now());
    checkpoints.save(checkpoint);
  }
}
