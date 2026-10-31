package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.security.Principal;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.*;
import com.fishcounter.backend.security.JwtService;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService auth;
  private final AuthenticationManager manager;
  private final SecurityContextRepository contexts;
  private final CsrfTokenRepository csrfTokens;
  private final JwtService jwt;

  public AuthController(
      AuthService auth,
      AuthenticationManager manager,
      SecurityContextRepository contexts,
      CsrfTokenRepository csrfTokens,
      JwtService jwt) {
    this.auth = auth;
    this.manager = manager;
    this.contexts = contexts;
    this.csrfTokens = csrfTokens;
    this.jwt = jwt;
  }

  @PostMapping("/token")
  public AuthDto.TokenResponse token(@Valid @RequestBody AuthDto.LoginRequest body) {
    var authentication = manager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
    return jwt.issue(authentication.getName());
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public AuthDto.UserResponse register(@Valid @RequestBody AuthDto.RegisterRequest request) {
    return auth.register(request);
  }

  @PostMapping("/login")
  public AuthDto.UserResponse login(
      @Valid @RequestBody AuthDto.LoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    var authentication =
        manager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
    new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
    new CsrfAuthenticationStrategy(csrfTokens).onAuthentication(authentication, request, response);
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(authentication);
    SecurityContextHolder.setContext(context);
    contexts.saveContext(context, request, response);
    return auth.getCurrentUser(authentication.getName());
  }

  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void logout(HttpServletRequest request, HttpServletResponse response) {
    new SecurityContextLogoutHandler()
        .logout(request, response, SecurityContextHolder.getContext().getAuthentication());
  }

  @GetMapping("/me")
  public AuthDto.UserResponse me(Principal principal) {
    return auth.getCurrentUser(principal.getName());
  }

  @GetMapping("/csrf")
  public CsrfToken csrf(CsrfToken token) {
    return token;
  }
}
