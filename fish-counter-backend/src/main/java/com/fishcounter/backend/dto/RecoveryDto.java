package com.fishcounter.backend.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.*;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class RecoveryDto {
  private RecoveryDto() {}

  public record RecoveryPuzzleResponse(String image, String challengeToken, Instant deadlineAt) {}

  public record RecoveryAnswerRequest(@NotBlank String challengeToken, @NotNull JsonNode answer) {
    /**
     * Accepts both the documented numeric answer and a Banana API response object containing a
     * numeric {@code solution}. The latter keeps older clients from failing when they submit the
     * upstream response directly.
     */
    public int answerValue() {
      JsonNode value = answer != null && answer.isObject() ? answer.path("solution") : answer;
      if (value == null || !value.isIntegralNumber() || !value.canConvertToInt())
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Answer must be an integer");
      return value.intValue();
    }
  }

  public record RecoveryResultResponse(
      boolean correct, int remainingLives, boolean recoveryRequired) {}
}
