import { describe, expect, it } from 'vitest'
import { MAX_UPLOAD_BYTES, validatePhoto } from './imageResize'

describe('validatePhoto', () => {
  it.each(['image/png', 'image/jpeg', 'image/webp'])('accepts %s', (type) => {
    expect(validatePhoto({ type, size: 50_000 })).toBeNull()
  })

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', 'text/plain', ''])(
    'rejects %s (SVG and GIF are refused on purpose)',
    (type) => {
      expect(validatePhoto({ type, size: 50_000 })).toMatch(/PNG, JPEG or WebP/)
    },
  )

  it('rejects empty and absurdly large originals', () => {
    expect(validatePhoto({ type: 'image/png', size: 0 })).toMatch(/empty/i)
    expect(validatePhoto({ type: 'image/png', size: 16 * 1024 * 1024 })).toMatch(/too large/i)
  })

  it('matches the backend upload limit', () => {
    expect(MAX_UPLOAD_BYTES).toBe(256 * 1024)
  })
})
