/*
 * Shrinks a picked photo before upload: longest side at most 1200 px, WebP
 * (JPEG where the browser can't make WebP, e.g. iPhone Safari), aiming for
 * about 150 KB. fitWithin and encodeSmallest are pure and tested; the
 * browser parts (decode, canvas) are in resizePhoto.
 */

export const MAX_SIDE = 1200
export const TARGET_BYTES = 150_000
const QUALITIES = [0.82, 0.72, 0.62, 0.52]

// Scales down so the longest side is at most `max`. Never enlarges.
export function fitWithin(width, height, max = MAX_SIDE) {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const scale = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

/*
 * encode(type, quality) → Blob. Tries WebP at falling quality and stops at
 * the first result under the target; if the browser hands back something
 * other than WebP, does the same with JPEG. Keeps the smallest if none fit.
 */
export async function encodeSmallest(encode, { targetBytes = TARGET_BYTES } = {}) {
  let type = 'image/webp'
  let smallest = null
  for (let i = 0; i < QUALITIES.length; i++) {
    const blob = await encode(type, QUALITIES[i])
    if (!blob) continue
    if (blob.type !== type) {
      if (type === 'image/webp') {
        type = 'image/jpeg'
        i = -1 // start the qualities again for JPEG
        continue
      }
    }
    if (!smallest || blob.size < smallest.size) smallest = blob
    if (blob.size <= targetBytes) return { blob, type }
  }
  if (!smallest) throw new Error("Couldn't encode the photo")
  return { blob: smallest, type }
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      // from-image: respect the phone's rotation so photos aren't sideways
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // fall back to <img> below
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Browser only: File → { blob, type }. Throws if the photo can't be read.
export async function resizePhoto(file) {
  const image = await decode(file)
  const { width, height } = fitWithin(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(image, 0, 0, width, height)
  image.close?.()
  return encodeSmallest((type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality)))
}
