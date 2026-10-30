package com.fishcounter.backend.client;

import org.junit.jupiter.api.Test;
import java.time.Instant;
import static org.junit.jupiter.api.Assertions.*;

class PuzzleStoreTest {
    @Test
    void checksOwnershipAndConsumesOnlyOnce() {
        var store = new PuzzleStore();
        var challenge = new PuzzleStore.Challenge(1, 2, 3, PuzzleStore.Type.FISH, 7, Instant.now().plusSeconds(60));
        var token = store.put(challenge);
        assertTrue(store.consume(token, 9, 2, 3, PuzzleStore.Type.FISH).isEmpty());
        assertTrue(store.consume(token, 1, 2, 4, PuzzleStore.Type.FISH).isEmpty());
        assertEquals(challenge, store.consume(token, 1, 2, 3, PuzzleStore.Type.FISH).orElseThrow());
        assertTrue(store.consume(token, 1, 2, 3, PuzzleStore.Type.FISH).isEmpty());
    }

    @Test
    void rejectsExpiredChallenges() {
        var store = new PuzzleStore();
        var challenge = new PuzzleStore.Challenge(1, 2, 3, PuzzleStore.Type.BANANA, 7, Instant.now().minusSeconds(1));
        assertThrows(IllegalArgumentException.class, () -> store.put(challenge));
    }
}
