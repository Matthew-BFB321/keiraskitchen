import { describe, it, expect, vi } from 'vitest'
import { fitWithin, encodeSmallest } from './imageResize.js'

describe('fitWithin', () => {
  it('shrinks the long side to 1200 px, keeping the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1200, height: 900 }) // iPhone landscape
    expect(fitWithin(3024, 4032)).toEqual({ width: 900, height: 1200 }) // portrait
    expect(fitWithin(3000, 3000)).toEqual({ width: 1200, height: 1200 })
  })

  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1200, 100)).toEqual({ width: 1200, height: 100 })
  })

  it('copes with odd sizes', () => {
    expect(fitWithin(5000, 1)).toEqual({ width: 1200, height: 1 }) // very thin panorama
    expect(fitWithin(1201.6, 900.4)).toEqual({ width: 1200, height: 899 })
    expect(fitWithin(0, 0)).toEqual({ width: 1, height: 1 })
  })
})

// A fake encoder: returns blobs of a chosen size per quality, as a browser would.
const encoder = (sizes, { webp = true } = {}) =>
  vi.fn(async (type, quality) => {
    const actualType = type === 'image/webp' && !webp ? 'image/png' : type
    return { type: actualType, size: sizes[quality] }
  })

describe('encodeSmallest', () => {
  it('stops at the first quality that is small enough', async () => {
    const encode = encoder({ 0.82: 120_000, 0.72: 90_000 })
    const result = await encodeSmallest(encode)
    expect(result).toEqual({ blob: { type: 'image/webp', size: 120_000 }, type: 'image/webp' })
    expect(encode).toHaveBeenCalledTimes(1)
  })

  it('lowers the quality until it is under about 150 KB', async () => {
    const encode = encoder({ 0.82: 300_000, 0.72: 210_000, 0.62: 140_000, 0.52: 100_000 })
    const result = await encodeSmallest(encode)
    expect(result.blob.size).toBe(140_000)
    expect(encode.mock.calls.map((c) => c[1])).toEqual([0.82, 0.72, 0.62])
  })

  it('keeps the smallest when nothing gets under the target', async () => {
    const encode = encoder({ 0.82: 500_000, 0.72: 400_000, 0.62: 300_000, 0.52: 250_000 })
    const result = await encodeSmallest(encode)
    expect(result).toEqual({ blob: { type: 'image/webp', size: 250_000 }, type: 'image/webp' })
  })

  it('switches to JPEG when the browser cannot make WebP (iPhone Safari)', async () => {
    const encode = encoder({ 0.82: 200_000, 0.72: 130_000 }, { webp: false })
    const result = await encodeSmallest(encode)
    expect(result.type).toBe('image/jpeg')
    expect(result.blob).toEqual({ type: 'image/jpeg', size: 130_000 })
    expect(encode.mock.calls.map((c) => c[0])).toEqual(['image/webp', 'image/jpeg', 'image/jpeg'])
  })

  it('fails clearly when nothing can be encoded', async () => {
    await expect(encodeSmallest(async () => null)).rejects.toThrow("Couldn't encode the photo")
  })
})
