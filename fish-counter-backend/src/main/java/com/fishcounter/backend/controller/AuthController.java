package com.fishcounter.backend.controller;

import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.security.GoogleTokenVerifier;
import com.fishcounter.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.*;
import com.fishcounter.backend.service.RefreshTokenService;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService auth;
  private final AuthenticationManager manager;
  private final SecurityContextRepository contexts;
  private final CsrfTokenRepository csrfTokens;
  private final RefreshTokenService tokens;
  private final GoogleTokenVerifier google;

  public AuthController(
      AuthService auth,
      AuthenticationManager manager,
      SecurityContextRepository contexts,
      CsrfTokenRepository csrfTokens,
      RefreshTokenService tokens,
      GoogleTokenVerifier google) {
    this.auth = auth;
    this.manager = manager;
    this.contexts = contexts;
    this.csrfTokens = csrfTokens;
    this.tokens = tokens;
    this.google = google;
  }

  @PostMapping("/refresh")
  public AuthDto.TokenResponse refresh(@Valid @RequestBody AuthDto.RefreshRequest body) {
    return tokens.refresh(body.refreshToken());
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public AuthDto.UserResponse register(@Valid @RequestBody AuthDto.RegisterRequest request) {
    return auth.register(request);
  }

  @PostMapping("/login")
  public AuthDto.LoginResponse login(
      @Valid @RequestBody AuthDto.LoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    var authentication =
        manager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
    var user = auth.getCurrentUser(authentication.getName());
    return startSession(authentication, user, request, response);
  }

  /**
   * Sign in with a Google ID token. Same result as {@code /login}: the CSRF-protected browser
   * session plus an access/refresh token pair.
   */
  @PostMapping("/google")
  public AuthDto.LoginResponse googleLogin(
      @Valid @RequestBody AuthDto.GoogleLoginRequest body,
      HttpServletRequest request,
      HttpServletResponse response) {
    var identity = google.verify(body.credential());
    var user = auth.loginWithGoogle(identity);
    var authentication =
        UsernamePasswordAuthenticationToken.authenticated(
            user.username(), null, List.of(new SimpleGrantedAuthority(user.role())));
    return startSession(authentication, user, request, response);
  }

  private AuthDto.LoginResponse startSession(
      Authentication authentication,
      AuthDto.UserResponse user,
      HttpServletRequest request,
      HttpServletResponse response) {
    var issued = tokens.issueForUser(user.id(), user.username());
    new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
    new CsrfAuthenticationStrategy(csrfTokens).onAuthentication(authentication, request, response);
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(authentication);
    SecurityContextHolder.setContext(context);
    contexts.saveContext(context, request, response);
    return new AuthDto.LoginResponse(user.id(), user.username(), user.role(), issued.accessToken(),
        issued.refreshToken(), issued.tokenType(), issued.expiresIn(), issued.refreshExpiresIn());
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
