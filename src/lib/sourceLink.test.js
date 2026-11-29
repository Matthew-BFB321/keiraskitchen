import { describe, it, expect } from 'vitest'
import { videoLink } from './sourceLink.js'

describe('videoLink', () => {
  it.each([
    ['https://www.instagram.com/reel/C8abc123/', 'https://www.instagram.com/reel/C8abc123/'],
    ['https://www.tiktok.com/@chef/video/7312345678', 'https://www.tiktok.com/@chef/video/7312345678'],
    ['http://example.co.za/recipes/bobotie', 'http://example.co.za/recipes/bobotie'],
    ['HTTPS://www.instagram.com/reel/x', 'https://www.instagram.com/reel/x'],
    ['  https://youtu.be/abc  ', 'https://youtu.be/abc'],
    ['www.instagram.com/reel/x', 'https://www.instagram.com/reel/x'],
    ['WWW.Instagram.com/reel/x', 'https://www.instagram.com/reel/x'],
  ])('%s → a link', (source, expected) => {
    expect(videoLink(source)).toBe(expected)
  })

  it.each([
    [null],
    [undefined],
    [''],
    ['   '],
    ['ChatGPT'],
    ['Instagram @handle'],
    ['https://'],
    ['https://localhost'],
    ['www.'],
    ['www. something'],
    ['javascript:alert(1)'],
    ['JavaScript:alert(document.cookie)'],
    ['data:text/html,<script>alert(1)</script>'],
    ['ftp://files.example.com/recipe.txt'],
    ['instagram.com/reel/x'],
  ])('%s → no button', (source) => {
    expect(videoLink(source)).toBeNull()
  })
})
