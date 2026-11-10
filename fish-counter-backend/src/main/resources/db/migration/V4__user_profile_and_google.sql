-- Profile editing, profile photo and Google sign-in.
-- All columns are nullable so existing rows stay valid: a NULL display_name falls
-- back to the username, a NULL google_sub means "password account".
ALTER TABLE users ADD COLUMN display_name VARCHAR(50);
ALTER TABLE users ADD COLUMN email VARCHAR(254);
ALTER TABLE users ADD COLUMN google_sub VARCHAR(64);
ALTER TABLE users ADD COLUMN picture_url VARCHAR(512);
ALTER TABLE users ADD COLUMN avatar_content_type VARCHAR(32);
ALTER TABLE users ADD COLUMN avatar_data BYTEA;
ALTER TABLE users ADD COLUMN avatar_updated_at TIMESTAMP WITH TIME ZONE;

-- One Google account maps to exactly one player (NULLs are allowed many times).
ALTER TABLE users ADD CONSTRAINT uk_users_google_sub UNIQUE (google_sub);

-- A stored photo always carries its type, and only the types the API accepts.
ALTER TABLE users ADD CONSTRAINT ck_users_avatar_consistent CHECK (
  (avatar_data IS NULL AND avatar_content_type IS NULL)
  OR (avatar_data IS NOT NULL AND avatar_content_type IN ('image/png', 'image/jpeg', 'image/webp'))
);
