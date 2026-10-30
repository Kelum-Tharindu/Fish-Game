package com.fishcounter.backend.client;

public interface PuzzleClient {
  Puzzle fetchPuzzle();

  record Puzzle(String image, int solution) {}
}
