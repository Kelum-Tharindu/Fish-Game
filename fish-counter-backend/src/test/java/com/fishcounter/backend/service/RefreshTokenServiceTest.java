package com.fishcounter.backend.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fishcounter.backend.entity.RefreshToken;
import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.repository.RefreshTokenRepository;
import com.fishcounter.backend.repository.UserRepository;
import com.fishcounter.backend.security.JwtService;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class RefreshTokenServiceTest {
  @Test
  void storesOnlyHashRotatesAndRejectsReplayAndExpiry() {
    var repository = mock(RefreshTokenRepository.class);
    var users = mock(UserRepository.class);
    var jwt = mock(JwtService.class);
    var stored = new AtomicReference<RefreshToken>();
    when(repository.save(any(RefreshToken.class))).thenAnswer(invocation -> {
      RefreshToken record = invocation.getArgument(0);
      stored.set(record);
      return record;
    });
    when(repository.findForUpdate(any())).thenAnswer(invocation -> {
      RefreshToken record = stored.get();
      return record != null && record.getTokenHash().equals(invocation.getArgument(0))
          ? Optional.of(record) : Optional.empty();
    });
    var user = new User();
    user.setUsername("player");
    when(users.findById(1L)).thenReturn(Optional.of(user));
    when(jwt.issue("player")).thenReturn("access");
    var service = new RefreshTokenService(repository, users, jwt);

    var first = service.issueForUser(1L, "player");
    assertNotEquals(first.refreshToken(), stored.get().getTokenHash());
    var second = service.refresh(first.refreshToken());
    assertNotEquals(first.refreshToken(), second.refreshToken());
    assertThrows(ResponseStatusException.class, () -> service.refresh(first.refreshToken()));
    stored.get().setExpiresAt(Instant.now().minusSeconds(1));
    assertThrows(ResponseStatusException.class, () -> service.refresh(second.refreshToken()));
  }
}
