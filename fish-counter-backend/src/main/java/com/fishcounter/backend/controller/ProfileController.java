package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.dto.ProgressDto;
import com.fishcounter.backend.service.LeaderboardService;
import com.fishcounter.backend.service.ProfileService;
import jakarta.validation.Valid;
import java.io.IOException;
import java.security.Principal;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/profile")
public class ProfileController {
  private final LeaderboardService service;
  private final ProfileService profiles;

  public ProfileController(LeaderboardService service, ProfileService profiles) {
    this.service = service;
    this.profiles = profiles;
  }

  @GetMapping
  public ProgressDto.PlayerProfileResponse profile(Principal principal) {
    return service.getProfile(principal.getName());
  }

  @PutMapping
  public AuthDto.UserResponse update(
      @Valid @RequestBody ProgressDto.ProfileUpdateRequest body, Principal principal) {
    return profiles.updateDisplayName(principal.getName(), body.displayName());
  }

  @PutMapping("/avatar")
  public AuthDto.UserResponse uploadAvatar(
      @RequestParam("file") MultipartFile file, Principal principal) {
    try {
      return profiles.updateAvatar(principal.getName(), file.getBytes());
    } catch (IOException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The photo could not be read");
    }
  }

  @DeleteMapping("/avatar")
  public AuthDto.UserResponse removeAvatar(Principal principal) {
    return profiles.removeAvatar(principal.getName());
  }
}
