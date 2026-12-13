// Optional: npm run build && npm run preview; with playwright-core and Chromium available:
// node tests/landing.browser.cjs http://localhost:4173
const { chromium } = require('playwright-core');
const origin = new URL(process.argv[2] || 'http://localhost:4173').origin;
const sizes = [[320,568],[360,640],[390,844],[430,932],[568,320],[641,780],
  [680,820],[768,1024],[844,390],[932,430],[1024,768],[1280,720],[1440,900]];
const failures = [];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BINARY });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => failures.push(e.message));
    await page.route('https://fonts.googleapis.com/**', r => r.abort());
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const stroke = proto.stroke;
      window.strokes = 0;
      proto.stroke = function () { window.strokes++; return stroke.call(this); };
    });
    for (const lang of ['ko','en']) {
      const other = lang === 'ko' ? 'en' : 'ko';
      const check = (ok, message) => { if (!ok) failures.push(lang + ': ' + message); };
      for (const path of ['', '/projects', '/about']) {
        const response = await page.goto(origin + '/' + lang + path);
        if (!response.ok()) throw Error(`${response.url()}: HTTP ${response.status()}`);
        check((await response.text()).includes('<html lang="' + lang + '"'), path + ' prerendered language');
        check(await page.locator('.logo').getAttribute('href') === '/' + lang, path + ' logo link');
        if (!path) {
          check(await page.locator('.hero-headlines h1').innerText() === 'Engineering Meets\nIntelligence.', 'headline break before Intelligence');
          const subtitle = page.locator('.hero-headlines p');
          check(await subtitle.getAttribute('lang') === lang, 'subtitle language');
          check(await subtitle.innerText() === (lang === 'ko'
            ? 'AI와 데이터 기술을 바탕으로 자체 소프트웨어를 개발하고 운영합니다.'
            : 'We build and run our own software products, with a focus on AI and data.'), 'localized subtitle');
          check(await page.locator('.brand-caption').textContent() === 'Adaptive Intelligence Works', 'original tile');
        }
        for (const [width, height] of sizes) {
          await page.setViewportSize({width, height});
          const issues = await page.evaluate(() => {
            const issues = [];
            const rect = el => el.getBoundingClientRect();
            const within = (el, parent) => {
              const a = rect(el), b = rect(parent);
              return a.left >= b.left - 1 && a.right <= b.right + 1 &&
                a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
            };
            const header = document.querySelector('.site-header');
            for (const el of header.querySelectorAll('a')) {
              if (!within(el, header)) issues.push('clipped nav');
              if (el.matches('.lang-button') && (parseFloat(getComputedStyle(el).fontSize) < 12 ||
                  rect(el).width < 32 || rect(el).height < 32)) issues.push('small language control');
            }
            const title = document.querySelector('.hero-headlines h1');
            if (title) {
              const style = getComputedStyle(title);
              const lines = Math.round(rect(title).height / parseFloat(style.lineHeight));
              if (parseFloat(style.fontSize) < 32) issues.push('undersized headline');
              if ((innerWidth === 320 && lines !== 3) || (innerWidth >= 390 && lines !== 2))
                issues.push('unexpected headline lines: ' + lines);
              const subtitle = document.querySelector('.hero-headlines p');
              if (rect(subtitle).bottom >= rect(document.querySelector('.brand-tile')).top)
                issues.push('tile overlaps subtitle');
            }
            const lede = document.querySelector('.page-lede p');
            if (lede && parseFloat(getComputedStyle(lede).fontSize) < 14) issues.push('small lede');
            for (const el of document.querySelectorAll('.hero-headlines h1,.hero-headlines p,.brand-tile,.project-copy,.project-actions a,.nati-preview-panel')) {
              if (!within(el, el.closest('.hero,.project-card')) || el.scrollWidth > el.clientWidth + 1)
                issues.push('clipped ' + (el.className || el.tagName));
            }
            return [...new Set(issues)];
          });
          if (issues.length) failures.push(`${lang}${path} ${width}×${height}: ${issues.join(', ')}`);
        }
        if (!path) {
          // Hydration may finish after load on a cold Worker. Wait for the final
          // viewport's backing store and a fully drawn tree, not a network delay.
          await page.waitForFunction(() => {
            const canvas = document.querySelector('canvas');
            return window.strokes >= 128 && canvas.width === innerWidth * devicePixelRatio;
          });
          await page.waitForTimeout(250); // Let the 180ms resize debounce settle.
          const strokes = () => page.evaluate(() => window.strokes);
          const before = await strokes();
          await page.locator('canvas').click();
          await page.waitForTimeout(180);
          check(before > 0 && await strokes() === before, 'reduced motion must draw once and ignore replay');
          await page.emulateMedia({reducedMotion:'no-preference'});
          await page.waitForTimeout(240);
          const playing = await strokes();
          check(playing > before, 'motion did not resume');
          await page.emulateMedia({reducedMotion:'reduce'});
          await page.waitForTimeout(100);
          const stopped = await strokes();
          await page.waitForTimeout(200);
          check(await strokes() === stopped, 'motion did not stop');
          await page.locator('.logo').click();
          check(new URL(page.url()).pathname === '/' + lang, 'logo changed language');
        } else {
          await page.locator('[data-lang="' + other + '"]').click();
          await page.waitForURL(origin + '/' + other + path);
          check(await page.locator('html').getAttribute('lang') === other, path + ' client language switch');
        }
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length) throw Error(failures.join('\n'));
  console.log('Landing: both locales, ' + sizes.length * 6 + ' layouts, navigation and motion passed');
})();
