import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The Spring Boot backend only allows the CORS origin configured in its
// FRONTEND_ORIGIN setting (default http://localhost:3000), so the dev and
// preview servers are pinned to port 3000. strictPort makes Vite fail loudly
// instead of silently moving to another port that the backend would reject.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    env: { VITE_API_BASE_URL: 'http://localhost:8080/api/v1' },
  },
})
