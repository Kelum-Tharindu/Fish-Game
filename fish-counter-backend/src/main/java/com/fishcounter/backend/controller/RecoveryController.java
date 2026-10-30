package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.RecoveryDto;
import com.fishcounter.backend.service.RecoveryService;
import jakarta.validation.Valid;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/recovery")
public class RecoveryController {
  private final RecoveryService service;

  public RecoveryController(RecoveryService service) {
    this.service = service;
  }

  @GetMapping("/puzzle")
  public RecoveryDto.RecoveryPuzzleResponse puzzle(Principal p) {
    return service.getRecoveryPuzzle(p.getName());
  }

  @PostMapping("/answer")
  public RecoveryDto.RecoveryResultResponse answer(
      Principal p, @Valid @RequestBody RecoveryDto.RecoveryAnswerRequest request) {
    return service.submitRecoveryAnswer(p.getName(), request);
  }
}
