package com.fishcounter.backend.exception;

import java.time.Instant;
import org.springframework.http.*;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class GlobalExceptionHandler {
  public record ErrorResponse(int status, String message, Instant timestamp) {}

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<ErrorResponse> status(ResponseStatusException ex) {
    return ResponseEntity.status(ex.getStatusCode())
        .body(new ErrorResponse(ex.getStatusCode().value(), ex.getReason(), Instant.now()));
  }

  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<ErrorResponse> authentication(AuthenticationException ex) {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(new ErrorResponse(401, "Invalid credentials", Instant.now()));
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  ResponseEntity<ErrorResponse> tooLarge(MaxUploadSizeExceededException ex) {
    return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
        .body(new ErrorResponse(413, "Photo is too large (256 KB at most)", Instant.now()));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<ErrorResponse> validation(MethodArgumentNotValidException ex) {
    return ResponseEntity.badRequest()
        .body(new ErrorResponse(400, "Invalid request", Instant.now()));
  }
}
