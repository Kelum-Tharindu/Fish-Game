package com.fishcounter.backend;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fishcounter.backend.config.SecurityConfig;
import com.fishcounter.backend.controller.AuthController;
import com.fishcounter.backend.dto.AuthDto;
import com.fishcounter.backend.security.JwtService;
import com.fishcounter.backend.service.AuthService;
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
  @MockitoBean AuthService auth;
  @MockitoBean UserDetailsService users;

  @Test
  void tokenAuthenticatesWithoutSessionAndRejectsTampering() throws Exception {
    when(users.loadUserByUsername("player")).thenReturn(User.withUsername("player")
        .password(new BCryptPasswordEncoder().encode("password123")).roles("PLAYER").build());
    when(auth.getCurrentUser("player")).thenReturn(new AuthDto.UserResponse(1L, "player", "ROLE_PLAYER"));
    var response = mvc.perform(post("/api/v1/auth/token").contentType(MediaType.APPLICATION_JSON)
            .content("{\"username\":\"player\",\"password\":\"password123\"}"))
        .andExpect(status().isOk()).andReturn();
    String token = json.readTree(response.getResponse().getContentAsString()).get("accessToken").asText();
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("player"));
    String[] parts = token.split("\\.");
    String tampered = parts[0] + "." + parts[1] + "." + (parts[2].charAt(0) == 'A' ? 'B' : 'A') + parts[2].substring(1);
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + tampered))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized());
    mvc.perform(post("/api/v1/auth/logout")).andExpect(status().isForbidden());
  }

  @Test
  void wrongCredentialsAreRejected() throws Exception {
    when(users.loadUserByUsername("player")).thenReturn(User.withUsername("player")
        .password(new BCryptPasswordEncoder().encode("password123")).roles("PLAYER").build());
    mvc.perform(post("/api/v1/auth/token").contentType(MediaType.APPLICATION_JSON)
            .content("{\"username\":\"player\",\"password\":\"wrong\"}"))
        .andExpect(status().isUnauthorized());
  }
}
