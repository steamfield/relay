import {chromium} from 'playwright';
import {resolve} from 'node:path';
const browser=await chromium.launch({headless:true});
try {
 for(const width of [1120,360]) {
  const page=await browser.newPage({viewport:{width,height:640},deviceScaleFactor:2});
  await page.goto('file://'+resolve('foreman-corrected.html'),{waitUntil:'load'});
  await page.waitForTimeout(2000);
  await page.screenshot({path:`captures/foreman-corrected.cinegram.${width}.png`,fullPage:true});
  console.log(width, (await page.locator('body').innerText()).slice(0,1200));
  await page.close();
 }
} finally {await browser.close()}
