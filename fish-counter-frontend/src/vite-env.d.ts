/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Spring Boot REST API, e.g. http://localhost:8080/api/v1 */
  readonly VITE_API_BASE_URL: string
  /**
   * Optional. Public OAuth 2.0 Web client id for "Continue with Google"; must equal the
   * backend's GOOGLE_CLIENT_ID. Not a secret. Empty/unset hides the Google button.
   */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
