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
          exchange.getResponseHeaders().add("Content-Type", "application/json");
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
  void mapsFishAndBananaWithoutExposingAnswersInImage() {
    String png = "iVBORw0KGgoA";
    response.set("{\"question\":\"" + png + "\",\"fish\":2,\"chest\":3}");
    var f = new FishApiClient(web, url).fetchPuzzle();
    assertEquals(2, f.solution());
    assertEquals(3, f.secondOperand());
    assertEquals("data:image/png;base64," + png, f.image());
    response.set("{\"question\":\"" + png + "\",\"solution\":7}");
    var b = new BananaApiClient(web, url).fetchPuzzle();
    assertEquals(7, b.solution());
    assertEquals("data:image/png;base64," + png, b.image());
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
