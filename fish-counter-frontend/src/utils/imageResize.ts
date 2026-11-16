

export const ACCEPTED_PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

export const MAX_UPLOAD_BYTES = 256 * 1024

const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024
const OUTPUT_SIZE = 256
const QUALITIES = [0.88, 0.75, 0.6, 0.45]

export function validatePhoto(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return 'Please choose a PNG, JPEG or WebP image.'
  }
  if (file.size === 0) return 'That file is empty.'
  if (file.size > MAX_ORIGINAL_BYTES) return 'That image is too large (15 MB at most).'
  return null
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

export async function resizeToSquareJpeg(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is not available in this browser.')

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )
    for (const quality of QUALITIES) {
      const blob = await toBlob(canvas, quality)
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
      }
    }
    throw new Error('That image could not be made small enough. Try a different one.')
  } finally {
    bitmap.close()
  }
}
