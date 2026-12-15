/** Capture the actual interactive preview. Pauses between actions give the viewer reading time. */
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, unlinkSync } from 'node:fs'
import { server } from '../../scripts/demo/server.mjs'
import assert from 'node:assert/strict'
const web = server()
await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
const b = await chromium.launch()
const size = { width: 1120, height: 820 }
mkdirSync('.qa', { recursive: true })
const p = await b.newPage({ viewport: size, recordVideo: { dir: '.qa', size } })
const video = p.video()
const pause = (duration) => p.waitForTimeout(duration)
const click = async (selector) => {
  const target = p.locator(selector)
  await target.hover()
  await pause(350)
  await target.click()
  await p.locator('.relay-camera').waitFor({ state: 'detached' })
  await pause(450)
}
try {
  await p.goto('http://127.0.0.1:' + web.address().port + '/#platform')
  await p.locator('.relay-enter').first().waitFor()
  await pause(800)
  await click('[aria-label="Explore Orders"]')
  await click('[aria-label="Explore Payment client"]')
  await click('[aria-label="Back to Orders"]')
  await click('[aria-label="Back to Shop platform"]')
  await click('[data-example="shop"]')
  await p.locator('.relay-play').click()
  await p.waitForFunction(() => document.querySelector('.relay-scrub input').valueAsNumber >= 230)
  await p.locator('.relay-enter[aria-label="Explore Payments"]').click()
  await p.locator('.relay-camera').waitFor({ state: 'detached' })
  await click('.relay-enter[aria-label="Explore Retries"]')
  await click('[aria-label="Back to Payments"]')
  await click('[aria-label="Back to Shop"]')
  const frozen = await p.locator('.relay-scrub input').inputValue()
  assert.ok(+frozen > 0 && +frozen < 700)
  await p.locator('.relay-play').click()
  await p.waitForFunction(() => document.querySelector('.relay-scrub input').valueAsNumber > 900)
  await click('button[aria-label="Paid"]')
  await p.waitForFunction(() => document.querySelector('.relay-play').innerText === 'Continue')
  await pause(700)
  console.log('Restored at', frozen, 'ms, paid settled at', await p.locator('.relay-scrub input').inputValue())
} finally {
  await p.close()
  await b.close()
  web.close()
}
const file = await video.path()
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  file,
  '-pix_fmt',
  'yuv420p',
  '-c:v',
  'libx264',
  '-crf',
  '17',
  '-movflags',
  '+faststart',
  'evidence/017/interactive.mp4',
])
unlinkSync(file)
