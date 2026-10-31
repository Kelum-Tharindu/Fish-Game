package com.fishcounter.backend.client;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.server.ResponseStatusException;
import reactor.netty.http.client.HttpClient;

class PuzzleClientTest {
  private HttpServer server;
  private String url;
  private WebClient web;
  private final AtomicReference<String> response = new AtomicReference<>();
  private final AtomicReference<String> responseContentType =
      new AtomicReference<>("application/json");

  @BeforeEach
  void start() throws Exception {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/puzzle",
        exchange -> {
          String body = response.get();
          if ("slow".equals(body)) {
            try {
              Thread.sleep(1000);
            } catch (InterruptedException e) {
              Thread.currentThread().interrupt();
            }
          }
          byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
          exchange.getResponseHeaders().add("Content-Type", responseContentType.get());
          exchange.sendResponseHeaders(200, bytes.length);
          try (var stream = exchange.getResponseBody()) {
            stream.write(bytes);
          }
        });
    server.start();
    url = "http://127.0.0.1:" + server.getAddress().getPort() + "/puzzle";
    web =
        WebClient.builder()
            .clientConnector(
                new ReactorClientHttpConnector(
                    HttpClient.create().responseTimeout(Duration.ofMillis(300))))
            .build();
  }

  @AfterEach
  void stop() {
    server.stop(0);
  }

  @Test
  void mapsFishAndBananaResponses() {
    String png = "iVBORw0KGgoA";
    response.set("{\"question\":\"" + png + "\",\"fish\":2,\"chest\":3}");
    var f = new FishApiClient(web, url).fetchPuzzle();
    assertEquals(2, f.solution());
    assertEquals(3, f.secondOperand());
    assertEquals(png, f.image());
    response.set("{\"question\":\"" + png + "\",\"solution\":7}");
    var b = new BananaApiClient(web, url).fetchPuzzle();
    assertEquals(7, b.solution());
    assertEquals("data:image/png;base64," + png, b.image());
  }

  @Test
  void passesBananaImageUrlThroughWithoutRequiringBase64() {
    String imageUrl = "https://www.sanfoh.com/uob/banana/data/tf5ee98cd2d0f07cf40ebb965d2n103.png";
    responseContentType.set("text/html");
    response.set("{\"question\":\"" + imageUrl + "\",\"solution\":3}");

    var puzzle = new BananaApiClient(web, url).fetchPuzzle();

    assertEquals(imageUrl, puzzle.image());
    assertEquals(3, puzzle.solution());
  }

  @Test
  void passesFishImageUrlThroughWithoutFetchingIt() {
    String imageUrl = "https://www.sanfoh.com/uob/fish/data/ch_4a8b06_233011_004x001.png";
    response.set("{\"question\":\"" + imageUrl + "\",\"fish\":1,\"chest\":4}");

    var puzzle = new FishApiClient(web, url).fetchPuzzle();

    assertEquals(1, puzzle.solution());
    assertEquals(4, puzzle.secondOperand());
    assertEquals(imageUrl, puzzle.image());
  }

  @Test
  void parsesFishJsonReturnedWithHtmlContentType() {
    String png = "iVBORw0KGgoA";
    responseContentType.set("text/html");
    response.set("{\"question\":\"" + png + "\",\"fish\":2,\"chest\":3}");

    var puzzle = new FishApiClient(web, url).fetchPuzzle();

    assertEquals(2, puzzle.solution());
    assertEquals(3, puzzle.secondOperand());
  }

  @Test
  void handlesInvalidJsonImagesAndTimeout() {
    var client = new FishApiClient(web, url);
    response.set("not json");
    assertThrows(ResponseStatusException.class, client::fetchPuzzle);
    response.set("{\"question\":\"\",\"fish\":2,\"chest\":3}");
    assertThrows(ResponseStatusException.class, client::fetchPuzzle);
    response.set("slow");
    assertThrows(ResponseStatusException.class, client::fetchPuzzle);
  }
}
