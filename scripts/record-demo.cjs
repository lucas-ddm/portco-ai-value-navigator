// Enregistre la vidéo de démonstration (≈ 90 s, sous-titres en anglais).
// Usage : npm run build && npx next start -p 3100, puis
//   node scripts/record-demo.cjs <dossier de sortie>
//   ffmpeg -i <dossier>/*.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart demo.mp4
// Partir de données de démo fraîches (supprimer data/navigator.db avant de lancer le serveur).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- script Node autonome
const { chromium } = require('playwright');
const BASE = 'http://localhost:3100';
const OUT = process.argv[2];

async function caption(p, text) {
  await p.evaluate((t) => {
    let el = document.getElementById('demo-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-caption';
      Object.assign(el.style, {
        position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', zIndex: 99999,
        maxWidth: '980px', padding: '14px 22px', background: 'rgba(15,27,45,0.94)', color: '#fff',
        font: '500 21px/1.4 "Helvetica Neue", Helvetica, Arial, sans-serif', borderRadius: '4px',
        boxShadow: '0 6px 24px rgba(0,0,0,.25)', textAlign: 'center', transition: 'opacity .3s',
      });
      document.body.appendChild(el);
      const main = document.querySelector('main');
      if (main) main.style.paddingBottom = '320px';
    }
    el.style.opacity = '0';
    setTimeout(() => { el.textContent = t; el.style.opacity = '1'; }, 150);
  }, text);
}
const wait = (p, ms) => p.waitForTimeout(ms);
async function scrollTo(p, selectorOrY, ms = 1200) {
  await p.evaluate((s) => {
    const y = typeof s === 'number' ? s : (document.querySelector(s)?.getBoundingClientRect().top ?? 0) + window.scrollY - 90;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, selectorOrY);
  await wait(p, ms);
}
async function focusText(p, text, highlight) {
  await p.evaluate(([t, hl]) => {
    const el = [...document.querySelectorAll('h4, button, label')].find((x) => x.textContent.includes(t));
    if (!el) return;
    const box = el.closest('section') || el;
    window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - 200, behavior: 'smooth' });
    document.querySelectorAll('.demo-hl').forEach((x) => { x.style.outline = ''; x.classList.remove('demo-hl'); });
    if (hl) {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(hl));
      if (b) { b.classList.add('demo-hl'); b.style.outline = '3px solid #c9692e'; b.style.outlineOffset = '3px'; }
    }
  }, [text, highlight]);
  await wait(p, 1400);
}
async function go(p, path) {
  await p.goto(BASE + path, { waitUntil: 'networkidle' });
}
async function section(p, title) {
  return p.evaluate((t) => {
    const h = [...document.querySelectorAll('h2, h3')].find((x) => x.textContent.includes(t));
    if (!h) return;
    window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' });
  }, title);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: OUT, size: { width: 1440, height: 900 } } });
  const p = await ctx.newPage();

  await go(p, '/');
  await caption(p, 'Portco AI Value Navigator: a value creation cockpit for a private equity fund. All data is fictitious.');
  await wait(p, 5000);
  await caption(p, 'The usual portfolio view: returns by portfolio company, gross MOIC and IRR, computed by tested functions.');
  await scrollTo(p, 420, 1500); await wait(p, 3500);
  await section(p, "Impact de l'IA"); await wait(p, 1200);
  await caption(p, 'The question a fund asks about AI: how much EBITDA is actually proven?');
  await wait(p, 4000);

  await go(p, '/ia');
  await caption(p, 'Of a 7.2 M€ AI EBITDA target, only 1.1 M€ is proven: measured, then signed off by each company\u2019s CFO.');
  await wait(p, 6000);
  await section(p, 'Initiatives à transformer'); await wait(p, 1200);
  await caption(p, 'Every other initiative is a forecast. The last column says what is missing before it can count.');
  await wait(p, 6000);
  await section(p, 'Activité déclarée'); await wait(p, 1200);
  await caption(p, '27,000 hours a year are reported as \u201csaved\u201d. They count for nothing until a decision turns them into EBITDA.');
  await wait(p, 6500);

  await go(p, '/initiatives/I05');
  await caption(p, 'One AI initiative: computer vision for quality control, measured on a pilot line against a control line.');
  await wait(p, 5000);
  await section(p, 'Effet mesuré'); await wait(p, 1200); await wait(p, 3000);
  await focusText(p, "Validation de l", "Valider l");
  await caption(p, 'Only the company\u2019s CFO can validate the impact. As the fund\u2019s operations team, the button is locked.');
  await wait(p, 5500);
  await p.locator('aside select').selectOption('Sophie Laurent');
  await p.waitForLoadState('networkidle'); await wait(p, 1500);
  await focusText(p, "Validation de l", "Valider l");
  await caption(p, 'Signed in as the CFO (sidebar), the button unlocks. She enters the impact she has verified: 880 k\u20ac.');
  await wait(p, 3500);
  await p.locator('input[name=amount]').fill('880');
  await wait(p, 1500);
  await p.getByRole('button', { name: "Valider l'impact" }).click();
  await p.getByText('Impact EBITDA validé par le DAF.').waitFor();
  await focusText(p, "Validation de l", "Retirer");
  await caption(p, 'Validated. The initiative now counts as proven EBITDA, and the validation is written to the audit log.');
  await wait(p, 4500);

  await go(p, '/ia');
  await caption(p, 'Proven AI EBITDA updates everywhere: 2.0 M€.');
  await wait(p, 4500);

  await go(p, '/journal');
  await caption(p, 'The audit log checks every validation. One signed after the company was sold is flagged and excluded.');
  await wait(p, 6500);

  await go(p, '/about');
  await caption(p, 'Built with Claude Code: Next.js, SQLite, a Claude-based assistant that never computes figures, unit and browser tests.');
  await wait(p, 6500);

  await ctx.close();
  await b.close();
})();
