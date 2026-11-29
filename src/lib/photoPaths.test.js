import { describe, it, expect } from 'vitest'
import { photoPath, photoRef, parsePhotoRef, isOwnPath, isExternalPhoto, extensionFor } from './photoPaths.js'

const USER = '8f14e45f-ceea-467a-9f4b-1d2a5b6c7d8e'
const RECIPE = '3b685710-33e4-41a2-b5cc-ce23a4f8cd47'

describe('photoPath', () => {
  it('puts the photo in the user\'s folder, named after the recipe', () => {
    expect(photoPath(USER, RECIPE)).toBe(`${USER}/${RECIPE}.webp`)
    expect(photoPath(USER, RECIPE, 'image/webp')).toBe(`${USER}/${RECIPE}.webp`)
  })

  it('uses .jpg for the JPEG fallback', () => {
    expect(photoPath(USER, RECIPE, 'image/jpeg')).toBe(`${USER}/${RECIPE}.jpg`)
    expect(extensionFor('image/jpeg')).toBe('jpg')
  })

  it('refuses ids that could escape the folder', () => {
    expect(() => photoPath('../other', RECIPE)).toThrow()
    expect(() => photoPath(USER, 'a/b')).toThrow()
    expect(() => photoPath('', RECIPE)).toThrow()
    expect(() => photoPath(USER, undefined)).toThrow()
  })
})

describe('photo references', () => {
  it('adds a version so a new photo never shows the old cached one', () => {
    expect(photoRef(`${USER}/${RECIPE}.webp`, 1700)).toBe(`${USER}/${RECIPE}.webp?v=1700`)
  })

  it('reads the path and version back', () => {
    expect(parsePhotoRef(`${USER}/${RECIPE}.webp?v=1700`)).toEqual({ path: `${USER}/${RECIPE}.webp`, version: '1700' })
    expect(parsePhotoRef(`${USER}/${RECIPE}.jpg`)).toEqual({ path: `${USER}/${RECIPE}.jpg`, version: null })
  })

  it('treats no photo and external links as not stored here', () => {
    expect(parsePhotoRef(null)).toBeNull()
    expect(parsePhotoRef('')).toBeNull()
    expect(parsePhotoRef('https://example.com/cake.jpg')).toBeNull()
    expect(isExternalPhoto('https://example.com/cake.jpg')).toBe(true)
    expect(isExternalPhoto(`${USER}/${RECIPE}.webp?v=1`)).toBe(false)
  })
})

describe('isOwnPath', () => {
  it('accepts only a file directly inside the user\'s own folder', () => {
    expect(isOwnPath(`${USER}/${RECIPE}.webp`, USER)).toBe(true)
    expect(isOwnPath(`someone-else/${RECIPE}.webp`, USER)).toBe(false)
    expect(isOwnPath(`${USER}/nested/${RECIPE}.webp`, USER)).toBe(false)
    expect(isOwnPath(`${USER}/`, USER)).toBe(false)
    expect(isOwnPath(null, USER)).toBe(false)
  })
})
