package com.fishcounter.backend.client;

public interface PuzzleClient {
  Puzzle fetchPuzzle();

  static String pngDataUri(String encoded) {
    if (encoded == null || encoded.length() > 2_000_000)
      throw new IllegalArgumentException("Invalid puzzle image");
    return pngDataUri(java.util.Base64.getDecoder().decode(encoded));
  }

  static String pngDataUri(byte[] bytes) {
    if (bytes == null || bytes.length > 1_500_000)
      throw new IllegalArgumentException("Invalid puzzle image");
    byte[] signature = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
    if (bytes.length <= signature.length) throw new IllegalArgumentException("Empty puzzle image");
    for (int i = 0; i < signature.length; i++)
      if (bytes[i] != signature[i]) throw new IllegalArgumentException("Invalid PNG image");
    return "data:image/png;base64," + java.util.Base64.getEncoder().encodeToString(bytes);
  }

  // For Fish, solution is the fish count and secondOperand is the chest count.
  record Puzzle(String image, int solution, Integer secondOperand) {
    public Puzzle(String image, int solution) {
      this(image, solution, null);
    }
  }
}
