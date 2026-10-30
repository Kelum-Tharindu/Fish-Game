package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.GameDto;
import com.fishcounter.backend.service.GameService;
import jakarta.validation.Valid;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/game")
public class GameController {
  private final GameService service;

  public GameController(GameService service) {
    this.service = service;
  }

  @PostMapping("/start")
  public GameDto.GameStateResponse start(
      Principal p, @Valid @RequestBody GameDto.StartGameRequest request) {
    return service.startGame(p.getName(), request);
  }

  @GetMapping("/round")
  public GameDto.RoundResponse round(Principal p) {
    return service.getCurrentRound(p.getName());
  }

  @PostMapping("/answer")
  public GameDto.AnswerResponse answer(
      Principal p, @Valid @RequestBody GameDto.SubmitAnswerRequest request) {
    return service.submitAnswer(p.getName(), request);
  }

  @PostMapping("/timeout")
  public GameDto.GameStateResponse timeout(
      Principal p, @Valid @RequestBody GameDto.TimeoutRequest request) {
    return service.timeout(p.getName(), request);
  }

  @PostMapping("/restart")
  public GameDto.GameStateResponse restart(Principal p) {
    return service.restartLevel(p.getName());
  }

  @GetMapping("/resume")
  public GameDto.GameStateResponse resume(Principal p) {
    return service.resumeGame(p.getName());
  }

  @PostMapping("/abandon")
  @org.springframework.web.bind.annotation.ResponseStatus(
      org.springframework.http.HttpStatus.NO_CONTENT)
  public void abandon(Principal principal) {
    service.abandonGame(principal.getName());
  }
}
