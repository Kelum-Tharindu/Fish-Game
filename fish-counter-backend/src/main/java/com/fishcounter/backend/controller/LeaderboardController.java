package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.ProgressDto;
import com.fishcounter.backend.enums.Difficulty;
import com.fishcounter.backend.service.LeaderboardService;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/leaderboard")
public class LeaderboardController {
  private final LeaderboardService service;

  public LeaderboardController(LeaderboardService service) {
    this.service = service;
  }

  @GetMapping("/{difficulty}")
  public ProgressDto.LeaderboardResponse leaderboard(
      @PathVariable Difficulty difficulty,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    if (page < 0 || size < 1 || size > 100)
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid pagination");
    return service.getLeaderboard(difficulty, PageRequest.of(page, size));
  }
}
