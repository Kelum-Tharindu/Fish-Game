package com.fishcounter.backend.dto;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class RecoveryDtoTest {
  private final ObjectMapper json = new ObjectMapper();

  @Test
  void acceptsNumericAnswerAndBananaResponseObject() throws Exception {
    var numeric =
        json.readValue(
            "{\"challengeToken\":\"token\",\"answer\":3}",
            RecoveryDto.RecoveryAnswerRequest.class);
    var bananaResponse =
        json.readValue(
            "{\"challengeToken\":\"token\",\"answer\":{\"question\":\"https://example.test/puzzle.png\",\"solution\":3}}",
            RecoveryDto.RecoveryAnswerRequest.class);

    assertEquals(3, numeric.answerValue());
    assertEquals(3, bananaResponse.answerValue());
  }

  @Test
  void rejectsObjectWithoutAnIntegerSolution() throws Exception {
    var request =
        json.readValue(
            "{\"challengeToken\":\"token\",\"answer\":{\"question\":\"https://example.test/puzzle.png\"}}",
            RecoveryDto.RecoveryAnswerRequest.class);

    assertThrows(ResponseStatusException.class, request::answerValue);
  }
}
