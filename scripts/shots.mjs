import { chromium } from 'playwright'

const URL = 'https://brace.saiff.cyou/'
const A = '{"user":{"id":42,"name":"Hana Adel","roles":["admin","editor"],"active":true},"plan":"pro","seats":3}'
const B = '{"user":{"id":42,"name":"Hana Adel","roles":["admin"],"active":false,"email":"hana@example.com"},"plan":"team","seats":5}'

const variants = [
  { name: 'desktop-en', w: 1440, h: 940, scale: 2, lang: 'en', mode: 'format' },
  { name: 'desktop-compare-en', w: 1440, h: 1000, scale: 2, lang: 'en', mode: 'compare' },
  { name: 'desktop-ar', w: 1440, h: 1000, scale: 2, lang: 'ar', mode: 'compare' },
  { name: 'mobile-ar', w: 390, h: 844, scale: 3, lang: 'ar', mode: 'format' }
]

const browser = await chromium.launch()
for (const v of variants) {
  let ok = false
  for (let attempt = 0; attempt < 4 && !ok; attempt++) {
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.scale, isMobile: v.w < 500, hasTouch: v.w < 500 })
    const page = await ctx.newPage()
    const bad = []
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`) })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    try {
      await page.goto(URL, { waitUntil: 'networkidle', timeout: 45000 })
      await page.evaluate(() => document.fonts.ready)
      if (v.lang === 'ar') {
        await page.getByRole('button', { name: 'التبديل للعربية' }).click({ timeout: 5000 })
        await page.waitForTimeout(400)
      }
      if (v.mode === 'compare') {
        await page.getByRole('button', { name: /^Compare$|^مقارنة$/ }).click()
        await page.waitForTimeout(300)
        const left = page.getByLabel(v.lang === 'ar' ? 'المستند أ' : 'Document A')
        const right = page.getByLabel(v.lang === 'ar' ? 'المستند ب' : 'Document B')
        await left.fill(A)
        await right.fill(B)
      } else {
        const input = page.getByLabel(v.lang === 'ar' ? 'المدخل' : 'Input')
        await input.fill(A)
      }
      await page.waitForTimeout(700)
      const styled = await page.evaluate(() => {
        const fam = getComputedStyle(document.body).fontFamily
        return document.styleSheets.length > 0 && (fam.includes('Plex Mono') || fam.includes('Plex Sans Arabic'))
      })
      const changed = await page.evaluate(() => document.body.innerText.includes('user') || document.body.innerText.includes('plan'))
      if (bad.length === 0 && styled && changed && errors.length === 0) {
        await page.screenshot({ path: `/downloads/brace-${v.name}.png`, fullPage: v.w < 500 })
        console.log(v.name, 'ok attempt', attempt + 1)
        ok = true
        if (v.name === 'desktop-en') {
          await page.getByRole('button', { name: 'Theme' }).click({ timeout: 4000 }).catch(() => {})
          await page.waitForTimeout(500)
          await page.screenshot({ path: '/downloads/brace-dark-en.png' })
          console.log('dark shot written')
        }
      } else {
        console.log(v.name, 'retry', attempt + 1, 'bad:', bad.slice(0, 3).join(' | '), 'styled:', styled, 'changed:', changed, 'errors:', errors.slice(0, 2).join(' | '))
        await page.waitForTimeout(2500)
      }
    } catch (e) {
      console.log(v.name, 'error attempt', attempt + 1, String(e).slice(0, 160))
      await page.waitForTimeout(2500)
    }
    await ctx.close()
  }
}
await browser.close()
