// “考考你”：读者先答公开题，再看 AI 答成什么样；下面是每位选手的成绩图，能存下来发给朋友。
import { mask } from './art.mjs';
import { num, taskName, who } from './components.mjs';
import { html, json, raw } from './lib/html.mjs';
import { t } from './lib/i18n.mjs';
import { rank, summary } from './lib/score.mjs';

const RED = '#d9231c'; const BOX = '#17121a'; const HIT = '#35e58c'; const SUB = '#b3a8ae';
const FONT = 'PingFang SC,Noto Sans CJK SC,Microsoft YaHei,system-ui,sans-serif';
// 图片里的字不会自己换行：汉字算一格，字母数字算半格，照格数断开，放不下就省略。
const cells = (s) => [...s].reduce((n, c) => n + (/[\u2e80-\uffef“”]/.test(c) ? 1 : 0.56), 0);
function wrap(text, width, most) {
  const lines = ['']; for (const c of text) { if (cells(lines.at(-1) + c) > width) lines.push(''); lines[lines.length - 1] += c; }
  return lines.length > most ? [...lines.slice(0, most - 1), `${lines[most - 1].slice(0, -1)}…`] : lines;
}
const line = (x, y, size, fill, text, more = '') => html`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${raw(more)}>${text}</text>`;
const BOLD = 'font-weight="700"'; const END = 'text-anchor="end"';

// 一张竖图。face 是头像，rows 是各项成绩，foot 是最下面那几句话。
function card({ title, name, note, face, score, full, rows, marks = [], foot, host }) {
  const size = Math.min(64, Math.floor(620 / cells(name)));
  return html`<svg class="scorecard" viewBox="0 0 1080 1350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${`${name} ${title} ${score}/${full}`}" font-family="${FONT}">
<rect width="1080" height="1350" fill="${BOX}"/><rect width="1080" height="132" fill="${RED}"/>${line(70, 84, 44, '#fff', 'Foil Bench', BOLD)}${line(1010, 84, 44, '#fff', title, END)}
<svg x="70" y="190" width="250" height="255">${face}</svg>${line(370, 316, size, '#fff', name, `${BOLD} data-name`)}${line(370, 376, 36, SUB, note)}
<text x="70" y="720" fill="${HIT}" font-size="290" font-weight="700" letter-spacing="-8">${score}<tspan font-size="104" fill="${SUB}" letter-spacing="0" dx="22">/${full}</tspan></text>
${rows.map((r, i) => { const y = 800 + i * Math.min(74, 240 / rows.length); return html`${line(70, y + 32, 36, '#fff', r.name)}<rect x="390" y="${y + 8}" width="460" height="26" rx="4" fill="#3a3038"/><rect x="390" y="${y + 8}" width="${(460 * r.got / r.of).toFixed(0)}" height="26" rx="4" fill="${r.got === r.of ? HIT : '#fff'}"/>${line(1010, y + 34, 36, '#fff', `${r.got}/${r.of}`, END)}`; })}
${marks.map((m, i) => html`${line(70, 806 + i * 54, 36, '#fff', m)}${line(1010, 806 + i * 54, 36, HIT, `{m${i}}`, END)}`)}
<path d="M70 1052H1010" stroke="#3a3038" stroke-width="3"/>${foot.map(([text, big], i) => line(70, 1112 + i * 58, big ? 44 : 34, big ? '#fff' : SUB, text, big ? BOLD : ''))}
${line(1010, 1318, 28, SUB, host, END)}</svg>`;
}

export function playPage(db, ctx, bank) {
  const lang = db.lang === 'en' ? 'en' : 'zh'; const tx = (k, v) => t(lang, k, v); const host = (db.site.url ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const title = `${db.by.types.get(bank.type).name} ${bank.label}`;
  const { ranked, rest } = rank(db, bank.id, db.by.boards.get(db.site.defaultBoard)); const ids = [...ranked, ...rest].map((x) => x.id);
  const open = new Map(ids.map((id) => [id, new Map(db.runs.filter((r) => r.status === 'valid' && r.release === bank.id && r.contestant === id).flatMap((r) => (r.open ?? []).map((x) => [x.puzzle, x])))]));
  const said = (p) => ids.map((id) => [id, open.get(id).get(p.id)]).filter(([, x]) => x);
  // 选择题只答了一个字母的，换成那个选项的话；选项前面的字母不带
  const plain = (o) => o.replace(/^[AB]:? /, ''); const words = (p, x) => (/^[AB]$/.test(x.said) ? plain(p.options.find((o) => o.startsWith(x.said)) ?? x.said) : x.said);
  const verdict = (p) => { const all = said(p); const wrong = all.filter(([, x]) => !x.right); const v = { n: all.length, ok: all.length - wrong.length }; return html`<p>${tx(!wrong.length ? 'playAll' : v.ok ? 'playSome' : 'playZero', v)}</p>${wrong.length ? html`<ul>${wrong.map(([id, x]) => html`<li>${tx('playSaid', { name: who(db, id).model.name, said: words(p, x) })}</li>`)}</ul>` : ''}`; };
  const ask = (text) => text.split('\n\n').map((part) => {
    const rows = part.split('\n'); if (rows[0].startsWith('|')) { const cut = rows.filter((r) => !/^\|[-|]+$/.test(r)).map((r) => r.split('|').slice(1, -1).map((c) => c.trim())); return html`<table>${cut.map((r, i) => html`<tr>${r.map((c, j) => (i && j ? html`<td>${c}</td>` : html`<th>${c}</th>`))}</tr>`)}</table>`; }
    const list = rows.filter((r) => r.startsWith('- ')); return html`${rows.filter((r) => !r.startsWith('- ')).map((r) => html`<p>${r}</p>`)}${list.length ? html`<ul>${list.map((r) => html`<li>${r.slice(2)}</li>`)}</ul>` : ''}`;
  });
  const shot = (id) => {
    const w = who(db, id); const s = summary(db, bank.id, id); const mine = open.get(id); const miss = db.puzzles.find((p) => mine.get(p.id) && !mine.get(p.id).right); const ok = [...mine.values()].filter((x) => x.right).length;
    const rows = bank.tasks.filter((k) => s.perTask.has(k)).map((k) => ({ name: taskName(bank, k), got: s.perTask.get(k).points, of: s.perTask.get(k).max }));
    const foot = miss ? [[tx('cardWrong', { task: miss.title })], ...wrap(tx('cardQuote', { said: words(miss, mine.get(miss.id)) }), 20, 2).map((x) => [x, true]), [tx('cardRight', { a: plain(miss.options[miss.answer]) })]] : mine.size === db.puzzles.length ? [[tx('cardClean'), true]] : [[`${tx('cardOpen')} ${ok}/${mine.size}`]];
    return card({ title, name: w.model.name, note: w.effort.name, face: mask(w.model, w.color, w.effort.level), score: num(s.points), full: s.max, rows, foot, host });
  };
  const me = card({ title: tx('playTitle'), name: tx('playYou'), note: ' ', face: mask({ id: 'reader' }, RED, 5), score: '{ok}', full: db.puzzles.length, rows: [], marks: db.puzzles.map((p) => p.title), foot: [['{beat}', true]], host });
  const totals = ids.filter((id) => open.get(id).size === db.puzzles.length).map((id) => [...open.get(id).values()].filter((x) => x.right).length);
  const save = (name) => html`<button type="button" class="btn" data-save="${name}">${tx('playSave')}</button>`;
  return html`<header class="page-head"><h1>${tx('playTitle')}</h1><p class="lead">${tx('playLead')}</p></header>
<section class="band flush" data-play><div class="in"><ol class="puzzles">${db.puzzles.map((p, i) => html`<li data-answer="${p.answer}"><h2><small>${tx('playNo', { n: i + 1 })}</small>${p.title}</h2><div class="ask">${ask(p.ask)}</div><div class="options">${p.options.map((o) => html`<button type="button">${o}</button>`)}</div>
<div class="reveal" aria-live="polite" hidden><p class="verdict" data-hit="${tx('playHit')}" data-miss="${tx('playMiss', { a: plain(p.options[p.answer]) })}"></p><p>${p.why}</p>${verdict(p)}</div></li>`)}</ol>
<div class="mine" hidden><div><h2>${tx('playResult')}</h2><p class="lead" data-score="${tx('playMine', { n: db.puzzles.length })}"></p><p class="actions">${save('foil-bench-me')}<button type="button" class="btn ghost" data-again>${tx('playAgain')}</button></p></div><template>${me}</template><div class="shot"></div></div>
<p class="note">${tx('playNote')}</p><p class="more"><a href="${ctx.url(`banks/${bank.id}.html`)}">${tx('playBoard')}</a></p></div><script type="application/json">${json({ totals, beat: [tx('playBeat'), tx('playTie'), tx('playLost')], marks: [tx('markHit'), tx('markMiss')] })}</script></section>
<section class="band tint"><div class="in"><h2>${tx('cardsTitle')}</h2><p class="lead">${tx('cardsLead')}</p><div class="shotgrid">${ids.map((id) => html`<figure data-shot>${shot(id)}${save(`foil-bench-${id}`)}</figure>`)}</div></div></section>`;
}
