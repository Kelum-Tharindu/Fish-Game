package com.fishcounter.backend.config;

import io.netty.channel.ChannelOption;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

@Configuration
public class WebClientConfig {
  @Bean
  WebClient puzzleWebClient(
      WebClient.Builder builder,
      @Value("${app.http.connect-timeout-ms}") int connectTimeout,
      @Value("${app.http.response-timeout-ms}") long responseTimeout) {
    var client =
        HttpClient.create()
            .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, connectTimeout)
            .responseTimeout(Duration.ofMillis(responseTimeout));
    return builder
        .clientConnector(new ReactorClientHttpConnector(client))
        .codecs(codecs -> codecs.defaultCodecs().maxInMemorySize(2_100_000))
        .build();
  }
}
