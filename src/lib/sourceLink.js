/*
 * The link for a recipe's "Watch the video" button, from its source.
 * Only real http(s) links with a proper host count; "www.…" without a scheme
 * is read as https. Anything else ("ChatGPT", a handle, javascript:, data:,
 * ftp:, broken links) gives null, so no button is shown.
 */
export function videoLink(source) {
  if (typeof source !== 'string') return null
  let text = source.trim()
  if (/^www\./i.test(text)) text = `https://${text}`

  let url
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  // A real host has at least two parts, e.g. instagram.com ("www." alone doesn't)
  if (url.hostname.split('.').filter(Boolean).length < 2) return null
  return url.href
}
