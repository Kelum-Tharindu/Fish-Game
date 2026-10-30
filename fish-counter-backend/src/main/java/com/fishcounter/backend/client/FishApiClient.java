package com.fishcounter.backend.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;

@Component
public class FishApiClient implements PuzzleClient {
  private static final Logger log = LoggerFactory.getLogger(FishApiClient.class);
  private static final ObjectMapper JSON = new ObjectMapper();
  private final WebClient web;
  private final String url;

  public FishApiClient(WebClient web, @Value("${app.fish-api-url}") String url) {
    this.web = web;
    this.url = url;
  }

  @Override
  public Puzzle fetchPuzzle() {
    try {
      String response =
          web.get()
              .uri(
                  org.springframework.web.util.UriComponentsBuilder.fromUriString(url)
                      .replaceQueryParam("out", "json")
                      .build()
                      .toUri())
              .retrieve()
              .bodyToMono(String.class)
              .block();
      JsonNode data = response == null ? null : JSON.readTree(response);
      if (data == null
          || !data.path("question").isTextual()
          || data.path("question").asText().isBlank()
          || !data.path("fish").isIntegralNumber()
          || !data.path("fish").canConvertToInt()
          || !data.path("chest").isIntegralNumber()
          || !data.path("chest").canConvertToInt()
          || data.path("fish").intValue() < 0
          || data.path("chest").intValue() < 0)
        throw new IllegalArgumentException("Invalid Fish API response");
      return new Puzzle(
          data.path("question").asText(),
          data.path("fish").intValue(),
          data.path("chest").intValue());
    } catch (Exception ex) {
      log.warn(
          "Fish puzzle service unavailable or returned invalid data ({})",
          ex.getClass().getSimpleName());
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Fish puzzle service unavailable");
    }
  }

}
