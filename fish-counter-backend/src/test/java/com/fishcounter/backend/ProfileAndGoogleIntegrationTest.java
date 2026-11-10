package com.fishcounter.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fishcounter.backend.client.BananaApiClient;
import com.fishcounter.backend.client.FishApiClient;
import com.fishcounter.backend.security.GoogleTokenVerifier;
import com.fishcounter.backend.security.GoogleTokenVerifier.GoogleIdentity;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.server.ResponseStatusException;

/** End to end against the real schema (incl. migration V4): Google sign-in and profile editing. */
@SpringBootTest
@AutoConfigureMockMvc
class ProfileAndGoogleIntegrationTest {
  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 9, 9, 9, 9};
  private static final String PICTURE = "https://lh3.googleusercontent.com/a/test-photo";

  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @MockitoBean GoogleTokenVerifier google;
  @MockitoBean FishApiClient fish;
  @MockitoBean BananaApiClient banana;

  private JsonNode body(MvcResult result) throws Exception {
    return json.readTree(result.getResponse().getContentAsString());
  }

  private String googleLogin(String sub, String name) throws Exception {
    when(google.verify("token-" + sub)).thenReturn(new GoogleIdentity(sub, sub + "@example.com", name, PICTURE));
    MvcResult result =
        mvc.perform(
                post("/api/v1/auth/google")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("credential", "token-" + sub))))
            .andExpect(status().isOk())
            .andReturn();
    return body(result).get("accessToken").asText();
  }

  private String bearer(String token) {
    return "Bearer " + token;
  }

  @Test
  void googleSignInCreatesThePlayerOnceAndIssuesWorkingTokens() throws Exception {
    String sub = UUID.randomUUID().toString();
    when(google.verify("token-" + sub)).thenReturn(new GoogleIdentity(sub, "dana@example.com", "Dana Diver", PICTURE));
    var first =
        body(
            mvc.perform(
                    post("/api/v1/auth/google")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"credential\":\"token-" + sub + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andReturn());
    String username = first.get("username").asText();
    assertTrue(username.startsWith("dana_diver"), username);

    String access = first.get("accessToken").asText();
    mvc.perform(get("/api/v1/auth/me").header("Authorization", bearer(access)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value(username))
        .andExpect(jsonPath("$.displayName").value("Dana Diver"))
        .andExpect(jsonPath("$.email").value("dana@example.com"))
        .andExpect(jsonPath("$.avatar").value(PICTURE))
        .andExpect(jsonPath("$.googleAccount").value(true));

    // Signing in again finds the same player instead of creating another.
    var second =
        body(
            mvc.perform(
                    post("/api/v1/auth/google")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"credential\":\"token-" + sub + "\"}"))
                .andExpect(status().isOk())
                .andReturn());
    assertEquals(first.get("id").asLong(), second.get("id").asLong());
    assertEquals(username, second.get("username").asText());
  }

  @Test
  void googleAccountsCannotUsePasswordLogin() throws Exception {
    String sub = UUID.randomUUID().toString();
    String access = googleLogin(sub, "Pat Password");
    String username =
        body(mvc.perform(get("/api/v1/auth/me").header("Authorization", bearer(access))).andReturn())
            .get("username")
            .asText();
    for (String guess : new String[] {"password123", sub, "", "changeme123"}) {
      mvc.perform(
              post("/api/v1/auth/login")
                  .with(csrf())
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(json.writeValueAsString(Map.of("username", username, "password", guess.isEmpty() ? "x" : guess))))
          .andExpect(status().isUnauthorized());
    }
  }

  @Test
  void badGoogleTokensAreRejected() throws Exception {
    when(google.verify(anyString()))
        .thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Invalid Google sign-in token"));
    mvc.perform(
            post("/api/v1/auth/google")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"credential\":\"forged\"}"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.message").value("Invalid Google sign-in token"));
    // Still CSRF-protected like the password login, and the credential is required.
    mvc.perform(post("/api/v1/auth/google").contentType(MediaType.APPLICATION_JSON).content("{\"credential\":\"x\"}"))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/auth/google").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void aPlayerCanEditTheDisplayNameAndManageTheProfilePhoto() throws Exception {
    String sub = UUID.randomUUID().toString();
    String auth = bearer(googleLogin(sub, "Edith Editor"));

    mvc.perform(put("/api/v1/profile").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"  Captain   Fin \"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.displayName").value("Captain Fin"));
    mvc.perform(get("/api/v1/profile").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.displayName").value("Captain Fin"))
        .andExpect(jsonPath("$.avatar").value(PICTURE))
        .andExpect(jsonPath("$.googleAccount").value(true));
    mvc.perform(put("/api/v1/profile").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"   \"}"))
        .andExpect(status().isBadRequest());

    // Upload: stored in the database and returned as a data URL, replacing the Google picture.
    mvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
            .file(new MockMultipartFile("file", "me.png", "image/png", PNG)).header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.avatar").value(org.hamcrest.Matchers.startsWith("data:image/png;base64,")));
    mvc.perform(get("/api/v1/profile").header("Authorization", auth))
        .andExpect(jsonPath("$.avatar").value(org.hamcrest.Matchers.startsWith("data:image/png;base64,")));

    // Removing it brings the Google picture back.
    mvc.perform(delete("/api/v1/profile/avatar").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.avatar").value(PICTURE));
  }

  @Test
  void invalidPhotosAreRejected() throws Exception {
    String auth = bearer(googleLogin(UUID.randomUUID().toString(), "Vera Validator"));
    mvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
            .file(new MockMultipartFile("file", "evil.png", "image/png", "<svg onload=alert(1)/>".getBytes()))
            .header("Authorization", auth))
        .andExpect(status().isUnsupportedMediaType());
    byte[] big = new byte[300 * 1024];
    System.arraycopy(PNG, 0, big, 0, PNG.length);
    mvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
            .file(new MockMultipartFile("file", "big.png", "image/png", big)).header("Authorization", auth))
        .andExpect(status().isPayloadTooLarge());
    mvc.perform(multipart(HttpMethod.PUT, "/api/v1/profile/avatar")
            .file(new MockMultipartFile("file", "empty.png", "image/png", new byte[0])).header("Authorization", auth))
        .andExpect(status().isBadRequest());
  }

  @Test
  void profileEditingRequiresSignIn() throws Exception {
    // (Without a CSRF token the session chain answers 403 first, like /auth/logout.)
    mvc.perform(put("/api/v1/profile").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"x\"}"))
        .andExpect(status().isUnauthorized());
    mvc.perform(delete("/api/v1/profile/avatar").with(csrf())).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/profile")).andExpect(status().isUnauthorized());
  }

  @Test
  void registeredPlayersGetTheirUsernameAsDisplayNameAndCanEditTheProfileToo() throws Exception {
    String name = "plain_" + UUID.randomUUID().toString().substring(0, 8);
    String creds = json.writeValueAsString(Map.of("username", name, "password", "password123"));
    mvc.perform(post("/api/v1/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(creds))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.displayName").value(name))
        .andExpect(jsonPath("$.googleAccount").value(false))
        .andExpect(jsonPath("$.avatar").doesNotExist());
    var login =
        body(mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(creds))
            .andExpect(status().isOk()).andReturn());
    String auth = bearer(login.get("accessToken").asText());
    mvc.perform(put("/api/v1/profile").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"Plain Pat\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value(name))
        .andExpect(jsonPath("$.displayName").value("Plain Pat"));
    // The login name (the token subject) is unchanged, so the same token keeps working.
    mvc.perform(get("/api/v1/auth/me").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value(name));
  }
}
