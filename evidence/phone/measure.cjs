const { chromium } = require("playwright"),
  { pathToFileURL } = require("node:url"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    console.log(browser.version(), require("playwright/package.json").version);
    const page = await browser.newPage({
      viewport: { width: 360, height: 640 },
    });
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 640 });
      for (const scene of ["rr", "foreman", "billing"]) {
        await page.goto(
          pathToFileURL("mocks/figure.html") +
            "?page=phone&top=1&scene=" +
            scene,
        );
        await page.waitForSelector('html[data-ready="1"]');
        const slot = await page
          .locator(".host-slot")
          .evaluate((s) => [
            s.clientWidth,
            s.scrollWidth,
            document.documentElement.scrollWidth,
          ]);
        assert.deepEqual(slot, [width - 32, width - 32, width]);
        console.log(width, scene, slot);
      }
      for (const d of ["ordersPhone", "payclientPhone", "foremanPhone"]) {
        await page.goto(pathToFileURL("mocks/comp.html") + "?d=" + d);
        const m = await page
          .locator("svg")
          .first()
          .evaluate((svg, w) => {
            const natural = svg.getBoundingClientRect().width,
              viewBox = svg.getAttribute("viewBox");
            const sizes = () =>
              [...svg.querySelectorAll("text")]
                .filter((t) => t.textContent.trim())
                .map((t) => [
                  t.textContent,
                  Number(
                    (
                      parseFloat(getComputedStyle(t).fontSize) *
                      t.getScreenCTM().a
                    ).toFixed(2),
                  ),
                ]);
            const initial = sizes();
            svg.style.width = w + "px";
            svg.style.height = "auto";
            const scaled = sizes();
            return {
              natural,
              viewBox,
              min: Math.min(...initial.map((v) => v[1])),
              scaledMin: Math.min(...scaled.map((v) => v[1])),
              below: scaled.filter((v) => v[1] < 12).slice(0, 4),
            };
          }, width - 32);
        assert.equal(m.natural, 360);
        assert.equal(m.min, 12);
        assert.equal(
          m.scaledMin,
          Number(((12 * (width - 32)) / 360).toFixed(2)),
        );
        console.log(width, d, m);
      }
    }
  } finally {
    await browser.close();
  }
})();
