// Makes the app icons, favicon and iPhone splash from Keira's drawings.
// Run by hand after a drawing changes (not part of the build):
//
//   node scripts/make-icons.mjs
//
// Needs Microsoft Edge (or set EDGE to a Chrome/Edge path) and `npm install`
// (for the Caveat font). Renders each image in headless Edge at its exact
// pixel size and writes it to public/. Commit the results.
//
// Sources: design/drawings/icon.svg, icon-maskable.svg, hero.svg and the
// app's src/assets/wordmark.svg (already cropped, holes cut, recoloured).
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p))
const out = (p) => join(root, 'public', p)
const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const LINEN = '#F7EFE4' // --color-bg in src/theme.css
const MUTED = '#75604F' // --color-muted

// Drop the drawing app's metadata (C2PA) and round long decimals: same image, smaller file.
function cleanSvg(svg) {
  return svg
    .replace(/<metadata>.*?<\/metadata>/s, '')
    .replace(/ xmlns:c2pa="[^"]*"/, '')
    .replace(/(\d+\.\d)\d+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
const dataUrl = (type, buf) => `data:${type};base64,${Buffer.from(buf).toString('base64')}`

const icon = cleanSvg(read('design/drawings/icon.svg').toString())
const maskable = cleanSvg(read('design/drawings/icon-maskable.svg').toString())
const hero = read('design/drawings/hero.svg').toString().replace(/#BF5F3C/gi, '#B8553A') // theme terracotta, as in src/assets/hero.svg
const wordmark = read('src/assets/wordmark.svg').toString()
const caveat = read('node_modules/@fontsource/caveat/files/caveat-latin-700-normal.woff2')

const page = (body, css = '') => `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; padding: 0; overflow: hidden; }
  img { display: block; }
  ${css}</style></head><body>${body}</body></html>`

const iconPage = (svg, size) => page(`<img src="${dataUrl('image/svg+xml', svg)}" width="${size}" height="${size}">`)

// iPhone 14 Pro portrait, 393 × 852 points at 3×
const SPLASH_W = 1179
const SPLASH_H = 2556
const splashPage = page(
  `<main>
     <img class="hero" src="${dataUrl('image/svg+xml', hero)}" alt="">
     <img class="wordmark" src="${dataUrl('image/svg+xml', wordmark)}" alt="">
   </main>
   <p class="credit">made for Keira, by Matthew</p>`,
  `@font-face { font-family: Caveat; font-weight: 700; src: url(${dataUrl('font/woff2', caveat)}) format('woff2'); }
   body { width: ${SPLASH_W}px; height: ${SPLASH_H}px; background: ${LINEN}; position: relative; }
   main { position: absolute; left: 0; right: 0; top: 45%; transform: translateY(-50%);
          display: flex; flex-direction: column; align-items: center; gap: 96px; }
   .hero { width: 40%; height: auto; }
   .wordmark { width: 60%; height: auto; }
   .credit { position: absolute; left: 0; right: 0; bottom: 260px; margin: 0; text-align: center;
             font-family: Caveat; font-weight: 700; font-size: 84px; color: ${MUTED}; }`,
)

const jobs = [
  { file: 'pwa-192x192.png', w: 192, h: 192, html: iconPage(icon, 192) },
  { file: 'pwa-512x512.png', w: 512, h: 512, html: iconPage(icon, 512) },
  { file: 'maskable-512x512.png', w: 512, h: 512, html: iconPage(maskable, 512) },
  { file: 'apple-touch-icon.png', w: 180, h: 180, html: iconPage(icon, 180) },
  { file: 'apple-splash-1179x2556.png', w: SPLASH_W, h: SPLASH_H, html: splashPage, font: true },
]

// --- headless Edge over the DevTools protocol ---
const profile = mkdtempSync(join(tmpdir(), 'kk-icons-'))
const port = 9350
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'])
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let wsUrl
for (let i = 0; i < 60 && !wsUrl; i++) {
  await sleep(250)
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl } catch {}
}
if (!wsUrl) throw new Error(`Couldn't start Edge at ${EDGE}`)
const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r))
let nextId = 1
const pending = new Map()
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
})
const send = (method, params = {}) => new Promise((resolve) => { const id = nextId++; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })) })
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value

await send('Page.enable')
// Opaque white behind the page: every image covers it fully, so no transparency
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 255, g: 255, b: 255, a: 1 } })

for (const job of jobs) {
  await send('Emulation.setDeviceMetricsOverride', { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false })
  const frameId = (await send('Page.getFrameTree')).result.frameTree.frame.id
  await send('Page.setDocumentContent', { frameId, html: job.html })
  await evaluate(`Promise.all([...document.images].map((i) => i.decode())).then(() => document.fonts.ready).then(() => true)`)
  if (job.font) {
    const ok = await evaluate(`document.fonts.check('700 84px Caveat')`)
    if (!ok) throw new Error('Caveat did not load for the splash')
  }
  await sleep(200)
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: job.w, height: job.h, scale: 1 } })
  writeFileSync(out(job.file), Buffer.from(shot.result.data, 'base64'))
  console.log(`public/${job.file}  ${job.w}×${job.h}`)
}

writeFileSync(out('favicon.svg'), icon + '\n')
console.log('public/favicon.svg  (from icon.svg)')

ws.close()
edge.kill()
await sleep(500)
try { rmSync(profile, { recursive: true, force: true }) } catch {}
