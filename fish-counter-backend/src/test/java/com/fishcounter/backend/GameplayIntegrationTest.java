package com.fishcounter.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import com.fishcounter.backend.client.*;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class GameplayIntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired JdbcTemplate jdbc;
  @MockitoBean FishApiClient fish;
  @MockitoBean BananaApiClient banana;

  @BeforeEach
  void puzzles() {
    when(fish.fetchPuzzle())
        .thenReturn(new PuzzleClient.Puzzle("https://images.example/fish.png", 2, 3));
    when(banana.fetchPuzzle())
        .thenReturn(new PuzzleClient.Puzzle("https://images.example/banana.png", 7));
  }

  private JsonNode body(org.springframework.test.web.servlet.MvcResult r) throws Exception {
    return json.readTree(r.getResponse().getContentAsString());
  }

  private MockHttpSession player(String name) throws Exception {
    String creds =
        json.writeValueAsString(java.util.Map.of("username", name, "password", "password123"));
    mvc.perform(
            post("/api/v1/auth/register")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(creds))
        .andExpect(status().isCreated());
    var r =
        mvc.perform(
                post("/api/v1/auth/login")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(creds))
            .andExpect(status().isOk())
            .andReturn();
    return (MockHttpSession) r.getRequest().getSession(false);
  }

  private JsonNode start(MockHttpSession session, String difficulty) throws Exception {
    return body(
        mvc.perform(
                post("/api/v1/game/start")
                    .session(session)
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"difficulty\":\"" + difficulty + "\"}"))
            .andExpect(status().isOk())
            .andReturn());
  }

  private JsonNode round(MockHttpSession session) throws Exception {
    return body(
        mvc.perform(get("/api/v1/game/round").session(session))
            .andExpect(status().isOk())
            .andReturn());
  }

  private JsonNode answer(MockHttpSession session, JsonNode puzzle, int value) throws Exception {
    String payload =
        json.writeValueAsString(
            java.util.Map.of(
                "challengeToken", puzzle.get("challengeToken").asText(), "answer", value));
    return body(
        mvc.perform(
                post("/api/v1/game/answer")
                    .session(session)
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(payload))
            .andExpect(status().isOk())
            .andReturn());
  }

  @Test
  void bearerAuthenticationAndCsrfIsolation() throws Exception {
    String name = "jwt" + UUID.randomUUID().toString().replace("-", "");
    MockHttpSession session = player(name);
    String creds = json.writeValueAsString(java.util.Map.of("username", name, "password", "password123"));
    var tokenResponse = mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(creds))
        .andExpect(status().isOk()).andReturn();
    String token = body(tokenResponse).get("accessToken").asText();
    String refreshToken = body(tokenResponse).get("refreshToken").asText();
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.username").value(name));
    mvc.perform(post("/api/v1/game/start").header("Authorization", "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"difficulty\":\"EASY\"}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/v1/auth/me").session(session).header("Authorization", "Bearer invalid"))
        .andExpect(status().isUnauthorized());
    mvc.perform(post("/api/v1/game/abandon").session(session))
        .andExpect(status().isForbidden());
    var refreshed = mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
        .content(json.writeValueAsString(java.util.Map.of("refreshToken", refreshToken))))
        .andExpect(status().isOk()).andReturn();
    assertNotEquals(refreshToken, body(refreshed).get("refreshToken").asText());
    mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + body(refreshed).get("accessToken").asText()))
        .andExpect(status().isOk());
    mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
        .content(json.writeValueAsString(java.util.Map.of("refreshToken", refreshToken))))
        .andExpect(status().isUnauthorized());
    mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
        .content("{\"username\":\"" + name + "\",\"password\":\"wrong\"}"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void gameplayRecoveryRestartResumeAndIsolation() throws Exception {
    String name = "u" + UUID.randomUUID().toString().replace("-", "");
    var a = player(name);
    var b = player("v" + UUID.randomUUID().toString().replace("-", ""));
    String hash =
        jdbc.queryForObject("select password_hash from users where username=?", String.class, name);
    assertTrue(hash.startsWith("$2"));
    assertNotEquals("password123", hash);
    mvc.perform(get("/api/v1/profile")).andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/v1/game/start")
                .session(a)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
        .andExpect(status().isForbidden());
    assertEquals(1, start(a, "EASY").get("totalRounds").asInt());
    mvc.perform(get("/api/v1/game/resume").session(b)).andExpect(status().isNotFound());
    mvc.perform(get("/api/v1/recovery/puzzle").session(b)).andExpect(status().isNotFound());
    var first = round(a);
    assertFalse(first.has("solution"));
    assertEquals(0, answer(a, first, 99).get("state").get("remainingLives").asInt());
    var recovery =
        body(
            mvc.perform(get("/api/v1/recovery/puzzle").session(a))
                .andExpect(status().isOk())
                .andReturn());
    assertFalse(recovery.has("solution"));
    String recoveryBody =
        json.writeValueAsString(
            java.util.Map.of(
                "challengeToken", recovery.get("challengeToken").asText(), "answer", 7));
    mvc.perform(
            post("/api/v1/recovery/answer")
                .session(b)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(recoveryBody))
        .andExpect(status().isNotFound());
    mvc.perform(
            post("/api/v1/recovery/answer")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(recoveryBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.remainingLives").value(1));
    mvc.perform(
            post("/api/v1/recovery/answer")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(recoveryBody))
        .andExpect(status().isConflict());
    var solved = round(a);
    var completed = answer(a, solved, 2);
    assertEquals(2, completed.get("state").get("currentLevel").asInt());
    assertEquals(1, completed.get("completedLevel").get("level").asInt());
    var rank =
        body(
            mvc.perform(get("/api/v1/leaderboard/EASY").session(a))
                .andExpect(status().isOk())
                .andReturn());
    assertTrue(rank.get("entries").size() > 0);
    var second = round(a);
    assertFalse(answer(a, second, 100).get("correct").asBoolean());
    var restarted =
        body(
            mvc.perform(post("/api/v1/game/restart").session(a).with(csrf()))
                .andExpect(status().isOk())
                .andReturn());
    assertEquals(2, restarted.get("currentLevel").asInt());
    assertEquals(1, restarted.get("currentRound").asInt());
    assertEquals(0, restarted.get("currentScore").asInt());
    var timed = round(a);
    jdbc.update(
        "update game_checkpoint set round_deadline_at = now() - interval '1 second' where"
            + " user_id=(select id from users where username=?)",
        name);
    var resumed =
        body(
            mvc.perform(get("/api/v1/game/resume").session(a))
                .andExpect(status().isOk())
                .andReturn());
    assertEquals(0, resumed.get("remainingLives").asInt());
    assertEquals(1, resumed.get("livesLost").asInt());
    var resumedAgain =
        body(
            mvc.perform(get("/api/v1/game/resume").session(a))
                .andExpect(status().isOk())
                .andReturn());
    assertEquals(1, resumedAgain.get("livesLost").asInt());
    mvc.perform(post("/api/v1/auth/logout").session(a).with(csrf()))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/v1/auth/me").session(a)).andExpect(status().isUnauthorized());
  }

  @Test
  void allDifficultyAnswers() throws Exception {
    String[] modes = {"EASY", "MEDIUM", "HARD", "HARDEST"};
    int[] expected = {2, 5, 1, 6};
    for (int i = 0; i < modes.length; i++) {
      var player = player("p" + UUID.randomUUID().toString().replace("-", ""));
      start(player, modes[i]);
      var result = answer(player, round(player), expected[i]);
      assertTrue(result.get("correct").asBoolean());
      assertEquals(2, result.get("state").get("currentLevel").asInt());
    }
  }

  @Test
  void csrfBootstrapAndSessionLifecycle() throws Exception {
    var bootstrap = mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
    var session = (MockHttpSession) bootstrap.getRequest().getSession(false);
    var csrfToken = body(bootstrap).get("token").asText();
    String name = "c" + UUID.randomUUID().toString().replace("-", "");
    String creds =
        json.writeValueAsString(java.util.Map.of("username", name, "password", "password123"));
    mvc.perform(
            post("/api/v1/auth/register")
                .session(session)
                .header("X-CSRF-TOKEN", csrfToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(creds))
        .andExpect(status().isCreated());
    var login =
        mvc.perform(
                post("/api/v1/auth/login")
                    .session(session)
                    .header("X-CSRF-TOKEN", csrfToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(creds))
            .andExpect(status().isOk())
            .andReturn();
    var authenticated = (MockHttpSession) login.getRequest().getSession(false);
    mvc.perform(get("/api/v1/auth/me").session(authenticated))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value(name));
    mvc.perform(
            post("/api/v1/auth/logout").session(authenticated).header("X-CSRF-TOKEN", csrfToken))
        .andExpect(status().isForbidden());
    var fresh =
        mvc.perform(get("/api/v1/auth/csrf").session(authenticated))
            .andExpect(status().isOk())
            .andReturn();
    mvc.perform(
            post("/api/v1/auth/logout")
                .session(authenticated)
                .header("X-CSRF-TOKEN", body(fresh).get("token").asText()))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/v1/auth/me").session(authenticated)).andExpect(status().isUnauthorized());
  }

  @Test
  void timeoutIsIdempotentAndForeignRecoveryTokenIsRejected() throws Exception {
    String name = "t" + UUID.randomUUID().toString().replace("-", "");
    var a = player(name);
    var b = player("x" + UUID.randomUUID().toString().replace("-", ""));
    start(a, "EASY");
    start(b, "EASY");
    var first = round(a);
    String early =
        json.writeValueAsString(java.util.Map.of("deadlineAt", first.get("deadlineAt").asText()));
    mvc.perform(
            post("/api/v1/game/timeout")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(early))
        .andExpect(status().isConflict());
    jdbc.update(
        "update game_checkpoint set round_deadline_at = now() - interval '1 second' where"
            + " user_id=(select id from users where username=?)",
        name);
    var expired =
        jdbc.queryForObject(
                "select c.round_deadline_at from game_checkpoint c join users u on u.id=c.user_id"
                    + " where u.username=?",
                java.time.OffsetDateTime.class,
                name)
            .toInstant();
    String payload = json.writeValueAsString(java.util.Map.of("deadlineAt", expired.toString()));
    mvc.perform(
            post("/api/v1/game/timeout")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.remainingLives").value(0));
    mvc.perform(
            post("/api/v1/game/timeout")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isConflict());
    answer(b, round(b), 99);
    var puzzle =
        body(
            mvc.perform(get("/api/v1/recovery/puzzle").session(a))
                .andExpect(status().isOk())
                .andReturn());
    String recovery =
        json.writeValueAsString(
            java.util.Map.of("challengeToken", puzzle.get("challengeToken").asText(), "answer", 7));
    mvc.perform(
            post("/api/v1/recovery/answer")
                .session(b)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(recovery))
        .andExpect(status().isConflict());
    mvc.perform(
            post("/api/v1/recovery/answer")
                .session(a)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(recovery))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.remainingLives").value(1));
  }

  @Test
  void failedRunLossesCountAndReplayDoesNotAddScore() throws Exception {
    String name = "r" + UUID.randomUUID().toString().replace("-", "");
    var session = player(name);
    start(session, "EASY");
    answer(session, round(session), 2);
    var initialTotal =
        jdbc.queryForObject(
            "select p.total_score from player_progress p join users u on p.user_id=u.id where"
                + " u.username=? and p.difficulty='EASY'",
            Long.class,
            name);
    answer(session, round(session), 99);
    mvc.perform(post("/api/v1/game/restart").session(session).with(csrf()))
        .andExpect(status().isOk());
    var first = round(session);
    var firstResult = answer(session, first, 2);
    assertEquals(2, firstResult.get("state").get("currentRound").asInt());
    String duplicate =
        json.writeValueAsString(
            java.util.Map.of("challengeToken", first.get("challengeToken").asText(), "answer", 2));
    mvc.perform(
            post("/api/v1/game/answer")
                .session(session)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(duplicate))
        .andExpect(status().isConflict());
    var finalResult = answer(session, round(session), 2);
    var raw =
        firstResult
            .get("pointsAwarded")
            .decimalValue()
            .add(finalResult.get("pointsAwarded").decimalValue());
    long expected =
        new com.fishcounter.backend.service.ScoringService()
            .calculateLevelScore(
                raw, new com.fishcounter.backend.service.ScoringService().calculateAccuracy(2, 1));
    assertEquals(expected, finalResult.get("completedLevel").get("score").asLong());
    mvc.perform(post("/api/v1/game/abandon").session(session).with(csrf()))
        .andExpect(status().isNoContent());
    String replay = "{\"difficulty\":\"EASY\",\"level\":1}";
    mvc.perform(
            post("/api/v1/game/start")
                .session(session)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(replay))
        .andExpect(status().isOk());
    long beforeReplay =
        jdbc.queryForObject(
            "select p.total_score from player_progress p join users u on p.user_id=u.id where"
                + " u.username=? and p.difficulty='EASY'",
            Long.class,
            name);
    assertTrue(beforeReplay > initialTotal);
    answer(session, round(session), 2);
    long afterReplay =
        jdbc.queryForObject(
            "select p.total_score from player_progress p join users u on p.user_id=u.id where"
                + " u.username=? and p.difficulty='EASY'",
            Long.class,
            name);
    assertEquals(beforeReplay, afterReplay);
  }
}
