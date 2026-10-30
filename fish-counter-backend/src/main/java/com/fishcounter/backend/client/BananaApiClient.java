package com.fishcounter.backend.client;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;

@Component
public class BananaApiClient implements PuzzleClient {
  private static final Logger log = LoggerFactory.getLogger(BananaApiClient.class);
  private final WebClient web;
  private final String url;

  public BananaApiClient(WebClient web, @Value("${app.banana-api-url}") String url) {
    this.web = web;
    this.url = url;
  }

  @Override
  public Puzzle fetchPuzzle() {
    try {
      JsonNode data =
          web.get()
              .uri(
                  org.springframework.web.util.UriComponentsBuilder.fromUriString(url)
                      .replaceQueryParam("out", "json")
                      .replaceQueryParam("base64", "yes")
                      .build()
                      .toUri())
              .retrieve()
              .bodyToMono(JsonNode.class)
              .block();
      if (data == null
          || !data.path("question").isTextual()
          || data.path("question").asText().isBlank()
          || !data.path("solution").isIntegralNumber()
          || !data.path("solution").canConvertToInt())
        throw new IllegalArgumentException("Invalid Banana API response");
      return new Puzzle(
          PuzzleClient.pngDataUri(data.path("question").asText()),
          data.path("solution").intValue());
    } catch (RuntimeException ex) {
      log.warn(
          "Banana puzzle service unavailable or returned invalid data ({})",
          ex.getClass().getSimpleName());
      throw new ResponseStatusException(
          HttpStatus.BAD_GATEWAY, "Banana puzzle service unavailable");
    }
  }
}
