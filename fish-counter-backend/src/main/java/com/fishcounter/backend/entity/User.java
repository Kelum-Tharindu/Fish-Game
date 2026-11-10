package com.fishcounter.backend.entity;

import com.fishcounter.backend.enums.*;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "users",
    uniqueConstraints = {
      @UniqueConstraint(name = "uk_users_username", columnNames = "username"),
      @UniqueConstraint(name = "uk_users_google_sub", columnNames = "google_sub")
    })
@Getter
@Setter
@NoArgsConstructor
public class User {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  /** Permanent login name. It is the JWT subject, so it is never edited. */
  @Column(name = "username", nullable = false, length = 50)
  private String username;

  @Column(name = "password_hash", nullable = false)
  private String passwordHash;

  @Column(nullable = false, length = 32)
  private String role = "ROLE_PLAYER";

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  /** Editable name shown in the UI; null means "use the username". */
  @Column(name = "display_name", length = 50)
  private String displayName;

  @Column(name = "email", length = 254)
  private String email;

  /** Google's stable account id ("sub"); null for password-only accounts. */
  @Column(name = "google_sub", length = 64)
  private String googleSub;

  /** Profile picture URL supplied by Google; used until a photo is uploaded. */
  @Column(name = "picture_url", length = 512)
  private String pictureUrl;

  /** Uploaded profile photo (png/jpeg/webp), stored in the database. */
  @Column(name = "avatar_content_type", length = 32)
  private String avatarContentType;

  @Column(name = "avatar_data")
  private byte[] avatarData;

  @Column(name = "avatar_updated_at")
  private Instant avatarUpdatedAt;
}
