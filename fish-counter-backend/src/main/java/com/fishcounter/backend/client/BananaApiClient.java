package com.fishcounter.backend.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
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
  private static final ObjectMapper JSON = new ObjectMapper();
  private final WebClient web;
  private final String url;

  public BananaApiClient(WebClient web, @Value("${app.banana-api-url}") String url) {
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
              // The upstream API can return JSON with text/html content type.
              .bodyToMono(String.class)
              .block();
      JsonNode data = response == null ? null : JSON.readTree(response);
      if (data == null
          || !data.path("question").isTextual()
          || data.path("question").asText().isBlank()
          || !data.path("solution").isIntegralNumber()
          || !data.path("solution").canConvertToInt())
        throw new IllegalArgumentException("Invalid Banana API response");

      String question = data.path("question").asText();
      return new Puzzle(
          isHttpUrl(question) ? question : PuzzleClient.pngDataUri(question), data.path("solution").intValue());
    } catch (Exception ex) {
      log.warn(
          "Banana puzzle service unavailable or returned invalid data ({})",
          ex.getClass().getSimpleName());
      throw new ResponseStatusException(
          HttpStatus.BAD_GATEWAY, "Banana puzzle service unavailable");
    }
  }

  private static boolean isHttpUrl(String value) {
    try {
      String scheme = URI.create(value).getScheme();
      return "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
    } catch (IllegalArgumentException ex) {
      return false;
    }
  }
}
