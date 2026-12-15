/** Record the actual browser clock and controls for manual playback review. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { stage } from '../test/stage.mjs'
const temp = await mkdtemp(join(tmpdir(), 'relay-qa-'))
const env = await stage()
try {
  const viewport = { width: 1120, height: 840 }
  const context = await env.browser.newContext({ viewport, recordVideo: { dir: temp, size: viewport } })
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const hold = (duration) => page.waitForTimeout(duration)
  const button = (id) => page.locator('#' + id)
  const enter = (id) => page.locator('[data-node=' + id + ']').click()
  const until = (ms) =>
    page.locator('#time').evaluate(
      (el, target) =>
        new Promise((resolve, reject) => {
          const start = performance.now()
          function check() {
            if (el.valueAsNumber >= target) return resolve()
            if (performance.now() - start > 25000) return reject(new Error('Playback stalled'))
            requestAnimationFrame(check)
          }
          check()
        }),
      ms,
    )
  await page.goto(env.url + '/#shop')
  await button('play').waitFor()
  await hold(1100)
  await button('play').click()
  await until(240)
  await enter('payments')
  await hold(1100)
  await enter('retry')
  await hold(900)
  await button('play').click()
  await until(6400)
  await hold(600)
  await button('explore').click()
  await hold(1000)
  await page.locator('[data-go="shop.orders"]').click()
  await hold(1600)
  await button('back').click()
  await hold(800)
  await page.locator('#crumbs button').first().click()
  const checkpoint = Number(await button('time').inputValue())
  assert.ok(checkpoint > 0 && checkpoint < 700)
  await hold(900)
  await button('play').click()
  await until(1200)
  await page.evaluate(() => scrollTo(0, 0))
  await page.locator('[data-example=rr]').click()
  await button('play').waitFor()
  await hold(1300)
  await page.locator('#steps button').filter({ hasText: 'Release' }).click()
  await hold(800)
  await button('play').click()
  await until(16300)
  await button('play').click()
  await hold(1000)
  assert.deepEqual(errors, [])
  const video = page.video()
  await context.close()
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    await video.path(),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '17',
    '-movflags',
    'faststart',
    '../../evidence/009/walkthrough.mp4',
  ])
  console.log('Restored Shop checkpoint at ' + checkpoint + ' ms')
} finally {
  await env.close()
  await rm(temp, { recursive: true, force: true })
}
