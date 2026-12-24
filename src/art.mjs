// 全部插画都在这里用 SVG 画：首页大图、选手面罩、站标。
import { html, raw } from './lib/html.mjs';
import { t } from './lib/i18n.mjs';

const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);

function codeWindow(r, x, y, w, h, rot, tone) {
  const [body, bar] = tone;
  const lines = [];
  const colors = ['#f6e9e4', '#ff9d8f', '#8b7f86', '#8b7f86', '#ffd9a0', '#bfb4ba'];
  for (let ly = 34; ly < h - 12; ly += 15) {
    let lx = 14 + Math.floor(r() * 4) * 14;
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n && lx < w - 30; i++) {
      const lw = Math.min(18 + r() * 70, w - lx - 14);
      lines.push(`<rect x="${lx.toFixed(0)}" y="${ly}" width="${lw.toFixed(0)}" height="6" rx="3" fill="${colors[Math.floor(r() * colors.length)]}"/>`);
      lx += lw + 8;
    }
  }
  return `<g transform="translate(${x} ${y}) rotate(${rot} ${w / 2} ${h / 2})"><rect x="7" y="9" width="${w}" height="${h}" rx="9" fill="#7d0f0b" opacity=".55"/><rect width="${w}" height="${h}" rx="9" fill="${body}"/><path d="M0 9a9 9 0 0 1 9-9h${w - 18}a9 9 0 0 1 9 9v13H0z" fill="${bar}"/><circle cx="14" cy="11" r="3.6" fill="#d9231c"/><circle cx="26" cy="11" r="3.6" fill="#ffd9a0"/><circle cx="38" cy="11" r="3.6" fill="#8b7f86"/>${lines.join('')}</g>`;
}

function mountain() {
  const r = rng(20261222);
  const tones = [['#1d161b', '#3a2d35'], ['#2a2026', '#4a3a43'], ['#151014', '#33272e']];
  const rows = [[930, 40, 1, 150], [880, 120, 2, 170], [835, 205, 3, 170], [790, 290, 3, 190], [745, 385, 4, 180]];
  const out = [];
  for (const [x0, y, n, w] of rows) {
    for (let i = 0; i < n; i++) out.push(codeWindow(r, Math.round(x0 + i * (w * 0.74) + r() * 16), Math.round(y + r() * 16), w, 128, +(r() * 16 - 8).toFixed(1), tones[Math.floor(r() * 3)]));
  }
  return out.join('');
}

export function hero(lang = 'zh') {
  const limb = (d, w, c = '#fff') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return raw(`<svg class="hero-art" viewBox="0 0 1240 540" role="img" aria-label="${t(lang, 'heroAria')}">
<defs><linearGradient id="lame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f4f6"/><stop offset=".45" stop-color="#b9bac2"/><stop offset=".6" stop-color="#e9e9ee"/><stop offset="1" stop-color="#8f9099"/></linearGradient>
<radialGradient id="hit"><stop offset="0" stop-color="#e9fff3"/><stop offset=".3" stop-color="#35e58c"/><stop offset="1" stop-color="#35e58c" stop-opacity="0"/></radialGradient>
<pattern id="mesh" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H8M0 0V8" stroke="#6b626a" stroke-width="1.6"/></pattern></defs>
<path d="M-1500 500H2740V540H-1500z" fill="#8f120d"/><path d="M-1500 500H2740" stroke="#f2625a" stroke-width="3"/><path d="M-960 500v40M-580 500v40M-200 500v40M180 500v40M560 500v40M940 500v40M1320 500v40M1700 500v40M2080 500v40" stroke="#f2625a" stroke-width="3"/>
<ellipse cx="300" cy="506" rx="250" ry="9" fill="#5e0a07" opacity=".6"/>
${mountain()}
<g class="fencer">
${limb('M322 236 L232 262 L176 212', 36, '#d5d3d8')}<circle cx="172" cy="204" r="19" fill="#e9e7ec"/>
${limb('M286 372 L190 440 L104 482', 58, '#dddbe0')}${limb('M176 450 L108 482', 40, '#1d161b')}<path d="M70 500q-4-26 26-34l28 14q6 20-10 20z" fill="#1d161b"/>
${limb('M296 372 L436 384', 64)}${limb('M436 386 L444 452', 46)}${limb('M443 440 L445 470', 40, '#1d161b')}<path d="M424 500v-32h42l36 18q8 14-4 14z" fill="#1d161b"/>
<path d="M264 398 Q250 300 300 208 Q344 176 392 212 Q398 300 338 404 Q300 424 264 398z" fill="#fff"/>
<path d="M276 372 Q268 300 308 214 Q344 190 384 220 Q386 296 336 380 Q306 394 276 372z" fill="url(#lame)"/><path d="M276 372 Q306 394 336 380" stroke="#77777f" stroke-width="3" fill="none"/>
${limb('M362 236 L452 262 L536 232', 40)}
<path d="M346 196q30 30 74 4l4-22-74-8z" fill="#fff"/><path d="M340 122q6-54 58-52 46 4 50 58 0 50-34 66-30 10-56-10-20-22-18-62z" fill="#241c22"/><path d="M340 122q6-54 58-52 46 4 50 58 0 50-34 66-30 10-56-10-20-22-18-62z" fill="url(#mesh)"/><path d="M340 122q6-54 58-52-30 20-30 62 0 40 16 60-24-4-32-18-14-22-12-52z" fill="#fff"/>
<path d="M578 224 Q700 176 846 236" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M578 226 Q700 179 846 238" fill="none" stroke="#a7a5ad" stroke-width="2"/>
<path d="M530 236l44-14" stroke="#1d161b" stroke-width="15" stroke-linecap="round"/><path d="M566 196q26 26 14 60-18-2-26-24-4-24 12-36z" fill="#d9d8de"/><path d="M566 196q26 26 14 60-6-1-11-5 8-28-3-55z" fill="#8f9099"/><circle cx="534" cy="234" r="22" fill="#fff"/>
</g><circle class="flash" cx="848" cy="237" r="74" fill="url(#hit)"/><path d="M848 178v-26M848 296v26M789 237h-14M890 195l18-18M890 279l18 18M806 195l-14-14M806 279l-14 14" stroke="#eafff3" stroke-width="5" stroke-linecap="round"/><circle cx="848" cy="237" r="9" fill="#fff"/></svg>`);
}

// 选手面罩：颜色跟厂商走，网纹、护颈条纹由模型名决定，同一个模型永远是同一张脸。
export function mask(model, color, effortLevel) {
  const h = hash(model.id); const uid = `m${h.toString(36)}${Math.floor((effortLevel ?? 9))}`;
  const angle = [0, 30, 45, 60, 90, 20][h % 6]; const gap = 7 + (h >>> 4) % 4; const bib = (h >>> 8) % 5; const band = (h >>> 12) % 4;
  const stripes = [
    '<path d="M52 150h96v14H48z" fill="#fff" opacity=".85"/>',
    '<path d="M92 132h16v70H92z" fill="#fff" opacity=".85"/>',
    '<path d="M44 176L100 140l56 36v18l-56-36-56 36z" fill="#fff" opacity=".85"/>',
    '<circle cx="100" cy="170" r="17" fill="#fff" opacity=".85"/>',
    '<path d="M60 134h14v70H60zM126 134h14v70h-14z" fill="#fff" opacity=".85"/>',
  ][bib];
  const crown = ['', `<path d="M88 14h24v28H88z" fill="${color}"/>`, `<path d="M40 60q60-34 120 0v13q-60-34-120 0z" fill="${color}"/>`, `<path d="M66 24l12-6 10 24-12 4zM134 24l-12-6-10 24 12 4z" fill="${color}"/>`][band];
  return html`<svg class="mask" viewBox="0 0 200 204" aria-hidden="true"><defs><pattern id="${uid}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M0 0H${gap}M0 0V${gap}" stroke="#8d848b" stroke-width="1.5"/></pattern></defs>
<path d="M44 118h112l14 86H30z" fill="${color}"/>${raw(stripes)}
<path d="M100 8c46 0 66 30 66 68 0 44-30 74-66 74S34 120 34 76C34 38 54 8 100 8z" fill="#fff"/>${raw(crown)}
<path d="M100 36c32 0 48 18 48 44 0 32-22 58-48 58S52 112 52 80c0-26 16-44 48-44z" fill="#1d161b"/><path d="M100 36c32 0 48 18 48 44 0 32-22 58-48 58S52 112 52 80c0-26 16-44 48-44z" fill="url(#${uid})"/><path d="M66 58q14-14 34-14-22 10-28 34-10-6-6-20z" fill="#fff" opacity=".22"/></svg>`;
}

export const logo = raw('<svg class="logo" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#d9231c"/><path d="M8 37L37 12" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M11 26q10 1 12 12" stroke="#fff" stroke-width="3.4" stroke-linecap="round" fill="none"/><circle cx="38" cy="11" r="5.5" fill="#35e58c"/></svg>');
