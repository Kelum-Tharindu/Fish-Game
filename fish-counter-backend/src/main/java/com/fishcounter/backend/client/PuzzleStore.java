package com.fishcounter.backend.client;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
public class PuzzleStore {
  public enum Type {
    FISH,
    BANANA
  }

  public record Challenge(
      long userId,
      long levelAttemptId,
      int roundNo,
      Type type,
      int answer,
      Instant expiresAt,
      String image) {
    public Challenge(
        long userId, long levelAttemptId, int roundNo, Type type, int answer, Instant expiresAt) {
      this(userId, levelAttemptId, roundNo, type, answer, expiresAt, "");
    }
  }

  public record Active(String token, Challenge challenge) {}

  private static final int MAX_ENTRIES = 10000;
  private final SecureRandom random = new SecureRandom();
  private final Map<String, Challenge> entries = new HashMap<>();

  public synchronized String put(Challenge challenge) {
    Objects.requireNonNull(challenge);
    Objects.requireNonNull(challenge.type());
    Objects.requireNonNull(challenge.expiresAt());
    Instant now = Instant.now();
    entries.values().removeIf(c -> !c.expiresAt().isAfter(now));
    if (!challenge.expiresAt().isAfter(now))
      throw new IllegalArgumentException("Challenge already expired");
    if (entries.size() >= MAX_ENTRIES) throw new IllegalStateException("Puzzle store is full");
    String token;
    do {
      byte[] bytes = new byte[32];
      random.nextBytes(bytes);
      token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    } while (entries.containsKey(token));
    entries.put(token, challenge);
    return token;
  }

  public synchronized Optional<Active> find(
      long userId, long levelAttemptId, int roundNo, Type type, Instant deadline) {
    Instant now = Instant.now();
    entries.values().removeIf(c -> !c.expiresAt().isAfter(now));
    return entries.entrySet().stream()
        .filter(
            e -> {
              var c = e.getValue();
              return c.userId() == userId
                  && c.levelAttemptId() == levelAttemptId
                  && c.roundNo() == roundNo
                  && c.type() == type
                  && (deadline == null || c.expiresAt().equals(deadline));
            })
        .map(e -> new Active(e.getKey(), e.getValue()))
        .findFirst();
  }

  public synchronized void invalidate(long userId, long levelAttemptId) {
    entries.values().removeIf(c -> c.userId() == userId && c.levelAttemptId() == levelAttemptId);
  }

  public synchronized Optional<Challenge> consume(
      String token, long userId, long levelAttemptId, int roundNo, Type type) {
    Challenge c = entries.get(token);
    if (c == null) return Optional.empty();
    if (!c.expiresAt().isAfter(Instant.now())) {
      entries.remove(token);
      return Optional.empty();
    }
    if (c.userId() != userId
        || c.levelAttemptId() != levelAttemptId
        || c.roundNo() != roundNo
        || c.type() != type) return Optional.empty();
    entries.remove(token);
    return Optional.of(c);
  }
}
