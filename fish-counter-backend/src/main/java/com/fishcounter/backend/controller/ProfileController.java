package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.ProgressDto;
import com.fishcounter.backend.service.LeaderboardService;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/profile")
public class ProfileController {
  private final LeaderboardService service;

  public ProfileController(LeaderboardService service) {
    this.service = service;
  }

  @GetMapping
  public ProgressDto.PlayerProfileResponse profile(Principal principal) {
    return service.getProfile(principal.getName());
  }
}
