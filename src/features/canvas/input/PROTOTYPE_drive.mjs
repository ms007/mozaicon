import { chromium } from '/Users/seifm/Projects/Side/mozaicon/node_modules/playwright/index.mjs'
const CANVAS = 'svg[aria-label="Icon canvas"]'
const browser = await chromium.launch()
async function session(query, name, fn) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const logs = []
  page.on('console', (m) => {
    if (m.text().startsWith('[probe]')) logs.push(m.text().slice(8))
  })
  await page.goto('http://localhost:5199/' + query)
  await page.locator(CANVAS).waitFor()
  const box = await page.locator(CANVAS).boundingBox()
  const rect = async (x1, y1, x2, y2) => {
    await page.keyboard.press('r')
    await page.mouse.move(box.x + x1, box.y + y1)
    await page.mouse.down()
    await page.mouse.move(box.x + x2, box.y + y2, { steps: 6 })
    await page.mouse.up()
  }
  let pending = null
  const flush = async () => {
    if (pending) {
      logs.push('   -> ' + JSON.stringify(await page.evaluate(() => window.__probeState())))
      pending = null
    }
  }
  const mark = async (t) => {
    await flush()
    logs.push('==== ' + t)
    pending = t
  }
  await fn({ page, box, rect, mark })
  await flush()
  const count = await page.locator(CANVAS + ' [data-hit="shape"]').count()
  console.log(`\n######## ${name} (${query}) shapes=${count}\n` + logs.join('\n'))
  await page.close()
}

await session(
  '?probe=observe',
  'A observe: hit-test + old paths',
  async ({ page, box, rect, mark }) => {
    await rect(100, 100, 250, 250)
    await mark('after setup')
    await rect(350, 350, 200, 200)
    await mark('after setup (second drawn from 350 to 200, on top)')
    await mark('press empty')
    await page.mouse.click(box.x + 450, box.y + 60)
    await mark('press bottom shape only area')
    await page.mouse.click(box.x + 130, box.y + 130)
    await mark('press overlap area (top wins?)')
    await page.mouse.click(box.x + 225, box.y + 225)
    await mark('press handle of selected top shape (se corner 350,350)')
    await page.mouse.click(box.x + 350, box.y + 350)
    await mark('lock top shape')
    await page.evaluate(() => window.__probeLockLast())
    await mark('press locked top in overlap area')
    await page.mouse.click(box.x + 225, box.y + 225)
    await mark('press locked top only area')
    await page.mouse.click(box.x + 320, box.y + 320)
    await mark('rect tool armed, press ON a shape (O1)')
    await page.keyboard.press('r')
    await page.mouse.click(box.x + 130, box.y + 130)
  },
)
await session(
  '?probe=observe&locked=pass',
  'B locked pass-through',
  async ({ page, box, rect, mark }) => {
    await rect(100, 100, 250, 250)
    await rect(350, 350, 200, 200)
    await page.evaluate(() => window.__probeLockLast())
    await mark('press locked top in overlap area')
    await page.mouse.click(box.x + 225, box.y + 225)
    await mark('press locked top only area')
    await page.mouse.click(box.x + 320, box.y + 320)
  },
)
await session(
  '?probe=own',
  'C own Rect tool, old Select path in parallel',
  async ({ page, box, rect, mark }) => {
    await mark('draw rect via NEW path')
    await rect(100, 100, 250, 250)
    await mark('after setup')
    await mark('draw rect via NEW path starting ON a shape')
    await rect(150, 150, 300, 300)
    await mark('select via OLD path: click shape')
    await page.mouse.click(box.x + 280, box.y + 280)
    await mark('move via OLD path')
    await page.mouse.move(box.x + 280, box.y + 280)
    await page.mouse.down()
    await page.mouse.move(box.x + 320, box.y + 320, { steps: 5 })
    await page.mouse.up()
    await mark('marquee via OLD path')
    await page.mouse.move(box.x + 20, box.y + 20)
    await page.mouse.down()
    await page.mouse.move(box.x + 400, box.y + 400, { steps: 5 })
    await page.mouse.up()
    await mark('NEW path drag leaving artboard and window')
    await page.keyboard.press('r')
    await page.mouse.move(box.x + 300, box.y + 50)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width + 200, box.y + 50, { steps: 5 })
    await page.mouse.move(1500, 1000, { steps: 5 })
    await page.mouse.up()
    await mark('NEW path: draft unmount under capture? escape mid-drag')
    await page.keyboard.press('r')
    await page.mouse.move(box.x + 300, box.y + 300)
    await page.mouse.down()
    await page.mouse.move(box.x + 380, box.y + 380, { steps: 4 })
    await page.keyboard.press('Escape')
    await page.mouse.move(box.x + 400, box.y + 400, { steps: 3 })
    await page.mouse.up()
  },
)
await browser.close()
