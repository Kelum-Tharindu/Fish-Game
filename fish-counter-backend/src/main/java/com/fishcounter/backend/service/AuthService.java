package com.fishcounter.backend.service;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  private final UserRepository users;
  private final PasswordEncoder encoder;

  public AuthService(UserRepository users, PasswordEncoder encoder) {
    this.users = users;
    this.encoder = encoder;
  }

  @Transactional
  public AuthDto.UserResponse register(AuthDto.RegisterRequest request) {
    if (request.password().getBytes(StandardCharsets.UTF_8).length > 72)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password exceeds 72 UTF-8 bytes");
    if (users.existsByUsername(request.username()))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
    User user = new User();
    user.setUsername(request.username());
    user.setPasswordHash(encoder.encode(request.password()));
    try {
      users.saveAndFlush(user);
    } catch (DataIntegrityViolationException ex) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username already exists");
    }
    return response(user);
  }

  @Transactional(readOnly = true)
  public AuthDto.UserResponse getCurrentUser(String username) {
    return response(
        users
            .findByUsername(username)
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found")));
  }

  private AuthDto.UserResponse response(User user) {
    return new AuthDto.UserResponse(user.getId(), user.getUsername(), user.getRole());
  }
}
