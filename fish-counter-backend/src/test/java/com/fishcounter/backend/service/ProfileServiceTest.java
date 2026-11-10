package com.fishcounter.backend.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.repository.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class ProfileServiceTest {
  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
  private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16};
  private static final byte[] WEBP = {'R', 'I', 'F', 'F', 1, 0, 0, 0, 'W', 'E', 'B', 'P', 'V'};

  private final UserRepository users = mock(UserRepository.class);
  private final ProfileService service = new ProfileService(users);

  private User player() {
    var user = new User();
    user.setUsername("player");
    user.setPasswordHash("x");
    when(users.findByUsername("player")).thenReturn(Optional.of(user));
    when(users.save(any(User.class))).thenAnswer(call -> call.getArgument(0));
    return user;
  }

  private void assertStatus(HttpStatus expected, Runnable action) {
    var ex = assertThrows(ResponseStatusException.class, action::run);
    assertEquals(expected, ex.getStatusCode());
  }

  @Test
  void typeIsDecidedFromTheBytesNotTheFileName() {
    assertEquals("image/png", ProfileService.sniffImageType(PNG));
    assertEquals("image/jpeg", ProfileService.sniffImageType(JPEG));
    assertEquals("image/webp", ProfileService.sniffImageType(WEBP));
    assertNull(ProfileService.sniffImageType("<svg xmlns='http://www.w3.org/2000/svg'/>".getBytes()));
    assertNull(ProfileService.sniffImageType("GIF89a....".getBytes()));
    assertNull(ProfileService.sniffImageType(new byte[] {1, 2}));
  }

  @Test
  void storesAValidPhotoAndExposesItAsADataUrl() {
    var user = player();
    var response = service.updateAvatar("player", PNG);
    assertEquals("image/png", user.getAvatarContentType());
    assertArrayEquals(PNG, user.getAvatarData());
    assertTrue(response.avatar().startsWith("data:image/png;base64,"));
  }

  @Test
  void rejectsEmptyOversizedAndNonImageUploads() {
    player();
    assertStatus(HttpStatus.BAD_REQUEST, () -> service.updateAvatar("player", new byte[0]));
    assertStatus(
        HttpStatus.PAYLOAD_TOO_LARGE,
        () -> service.updateAvatar("player", new byte[ProfileService.MAX_AVATAR_BYTES + 1]));
    assertStatus(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        () -> service.updateAvatar("player", "just text".getBytes()));
  }

  @Test
  void removingThePhotoFallsBackToTheGooglePicture() {
    var user = player();
    user.setPictureUrl("https://lh3.googleusercontent.com/a/photo");
    service.updateAvatar("player", JPEG);
    var response = service.removeAvatar("player");
    assertNull(user.getAvatarData());
    assertNull(user.getAvatarContentType());
    assertEquals("https://lh3.googleusercontent.com/a/photo", response.avatar());
  }

  @Test
  void displayNameIsTrimmedCleanedAndValidated() {
    var user = player();
    assertEquals("Captain Fin", service.updateDisplayName("player", "  Captain\tFin \n").displayName());
    assertEquals("Captain Fin", user.getDisplayName());
    assertStatus(HttpStatus.BAD_REQUEST, () -> service.updateDisplayName("player", "   "));
    assertStatus(HttpStatus.BAD_REQUEST, () -> service.updateDisplayName("player", "x".repeat(51)));
  }

  @Test
  void blankDisplayNameFallsBackToTheUsernameInResponses() {
    var user = player();
    user.setDisplayName(null);
    assertEquals("player", UserMapper.displayName(user));
  }
}
