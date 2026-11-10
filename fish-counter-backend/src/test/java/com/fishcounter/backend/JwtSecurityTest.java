package com.fishcounter.backend;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fishcounter.backend.config.SecurityConfig;
import com.fishcounter.backend.controller.AuthController;
import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.security.GoogleTokenVerifier;
import com.fishcounter.backend.security.JwtService;
import com.fishcounter.backend.service.AuthService;
import com.fishcounter.backend.service.RefreshTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import com.fasterxml.jackson.databind.ObjectMapper;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, JwtService.class})
class JwtSecurityTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired JwtService jwt;
  @MockitoBean AuthService auth;
  @MockitoBean RefreshTokenService tokens;
  @MockitoBean UserDetailsService users;
  @MockitoBean GoogleTokenVerifier google;

  @Test
  void tokenAuthenticatesWithoutSessionAndRejectsTampering() throws Exception {
    when(users.loadUserByUsername("player")).thenReturn(User.withUsername("player")
        .password(new BCryptPasswordEncoder().encode("password123")).roles("PLAYER").build());
    when(auth.getCurrentUser("player")).thenReturn(new AuthDto.UserResponse(1L, "player", "ROLE_PLAYER", "player", null, null, false));
    when(tokens.issueForUser(1L, "player"))
        .thenReturn(new AuthDto.TokenResponse(jwt.issue("player"), "refresh-one", "Bearer", 900, 604800));
    var response = mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"username\":\"player\",\"password\":\"password123\"}"))
        .andExpect(status().isOk()).andReturn();
    String token = json.readTree(response.getResponse().getContentAsString()).get("accessToken").asText();
    org.junit.jupiter.api.Assertions.assertEquals("refresh-one", json.readTree(response.getResponse().getContentAsString()).get("refreshToken").asText());
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("player"));
    String[] parts = token.split("\\.");
    String tampered = parts[0] + "." + parts[1] + "." + (parts[2].charAt(0) == 'A' ? 'B' : 'A') + parts[2].substring(1);
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + tampered))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized());
    mvc.perform(post("/api/v1/auth/logout")).andExpect(status().isForbidden());
    when(tokens.refresh("refresh-one"))
        .thenReturn(new AuthDto.TokenResponse(jwt.issue("player"), "refresh-two", "Bearer", 900, 604800));
    mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
        .content("{\"refreshToken\":\"refresh-one\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.refreshToken").value("refresh-two"));
    mvc.perform(post("/api/v1/auth/token").with(csrf()).contentType(MediaType.APPLICATION_JSON)
        .content("{}")) .andExpect(status().isUnauthorized());
  }

  @Test
  void wrongCredentialsAreRejected() throws Exception {
    when(users.loadUserByUsername("player")).thenReturn(User.withUsername("player")
        .password(new BCryptPasswordEncoder().encode("password123")).roles("PLAYER").build());
    mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"username\":\"player\",\"password\":\"wrong\"}"))
        .andExpect(status().isUnauthorized());
  }
}
