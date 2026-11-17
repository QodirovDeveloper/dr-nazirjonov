/** Profile photos: what the server takes (POST /me/photo/: JPEG, PNG or WEBP up to 5 MB). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',')
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024
/** Longest side after shrinking: plenty for an avatar, and a phone camera shot stays well under 5 MB. */
const SIDE = 1024
/** Files at most this big and SIDE wide are sent as they are. */
const KEEP_BYTES = 1.5 * 1024 * 1024

/**
 * Checks the picked file and shrinks big photos on the device before upload.
 * Throws an Error with a message for the user when the file cannot be used.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (!PHOTO_TYPES.includes(file.type)) throw new Error('Faqat JPEG, PNG yoki WEBP rasm tanlang.')
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error('Rasmni ochib boʻlmadi. Boshqa rasm tanlang.') }
  const scale = Math.min(1, SIDE / Math.max(bmp.width, bmp.height))
  if (scale === 1 && file.size <= KEEP_BYTES) { bmp.close(); return file }
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) { bmp.close(); throw new Error('Rasmni tayyorlab boʻlmadi.') }
  g.fillStyle = '#fff'
  g.fillRect(0, 0, w, h)
  g.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.88))
  if (!blob) throw new Error('Rasmni tayyorlab boʻlmadi.')
  if (blob.size > PHOTO_MAX_BYTES) throw new Error('Rasm 5 MB dan katta.')
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' })
}
