import { mask } from './art.mjs';
import { date, duration, html, num, usd } from './lib/html.mjs';
import { t } from './lib/i18n.mjs';
import { ability } from './lib/ability.mjs';
import { stillIn, summary, tierOf, totals } from './lib/score.mjs';

const langOf = (db) => (db?.lang === 'en' ? 'en' : 'zh');
const OUT = (lang) => ({ pass: ['hit', t(lang, 'lampHit')], regression: ['off', t(lang, 'lampOff')], fail: ['miss', t(lang, 'lampMiss')] });

// 一场考试的一排灯：每轮一盏，绿灯里写这题的得分，没用上的机会画成小点。points 是这个等级每一轮通过给几分。
export function lamps(rounds, points, lang = 'zh') {
  const out = OUT(lang);
  const label = rounds.map((o, i) => `${t(lang, 'lampRound', { n: i + 1, out: out[o][1] })}${o === 'pass' ? t(lang, 'lampScore', { n: points[i] }) : ''}`).join(lang === 'en' ? '; ' : '，');
  return html`<span class="lamps" role="img" aria-label="${label}" title="${label}">${rounds.map((o, i) => html`<i class="lamp ${out[o][0]}">${o === 'pass' ? points[i] : ''}</i>`)}${Array.from({ length: points.length - rounds.length }, () => html`<i class="lamp unused"></i>`)}</span>`;
}

export const legend = (db) => { const lang = langOf(db); return html`<ul class="legend"><li><i class="lamp hit">3</i>${t(lang, 'legendHit')}</li><li><i class="lamp off"></i>${t(lang, 'legendOff')}</li><li><i class="lamp miss"></i>${t(lang, 'legendMiss')}</li><li><i class="lamp unused"></i>${t(lang, 'legendUnused')}</li><li><i class="none">${t(lang, 'unsat')}</i>${t(lang, 'legendNone')}</li></ul>`; };

export const tierTag = (tier) => html`<span class="tier" style="--t:${tier.color}">${tier.name}</span>`;

export function pips(effort, lang = 'zh') {
  return html`<span class="pips" role="img" aria-label="${t(lang, 'effortAria', { name: effort.name })}">${[1, 2, 3, 4, 5].map((n) => html`<i class="${effort.level == null ? 'na' : n <= effort.level ? 'on' : ''}"></i>`)}</span>`;
}

export function vendorName(db, id) {
  const v = db.by.vendors.get(id);
  return db.lang === 'en' ? (v?.name ?? v?.nameEn ?? id) : id;
}

export function who(db, id) {
  const c = db.by.contestants.get(id); const model = db.by.models.get(c.model); const harness = db.by.harnesses.get(c.harness); const effort = db.by.efforts.get(c.effort);
  return { c, model, harness, effort, color: db.by.vendors.get(model.vendor).color, vendor: vendorName(db, model.vendor), full: `${model.name} · ${harness.name} · ${effort.name}`, short: `${model.name} ${effort.name}` };
}

export function record(db, id) {
  const lang = langOf(db); const parts = [];
  for (const bank of [...db.releases].reverse()) {
    const s = summary(db, bank.id, id);
    if (s.attempts.length) parts.push(t(lang, 'recordScore', { bank: bank.id, points: num(s.points), max: s.max, live: stillIn(db, bank.id, id) ? t(lang, 'recordLive') : '', cov: coverage(s, lang) }));
    else if (bank.status === 'running' && bank.roster?.includes(id)) parts.push(t(lang, 'recordRunning', { bank: bank.id }));
  }
  const works = db.works.filter((w) => w.contestant === id).length;
  if (works) parts.push(t(lang, 'recordWorks', { n: works }));
  if (!parts.length) parts.push(t(lang, 'recordNone'));
  return parts;
}

const FMT = { index: (v) => Math.round(v).toLocaleString('en-US'), signed: (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`, usd, count: (v) => Math.round(v).toLocaleString('en-US') };
export const reading = (item, lang = 'zh') => (item.raw == null ? t(lang, 'none') : FMT[item.metric.format](item.raw));
const pt = (v, lang) => (v == null ? t(lang, 'none') : Math.round(v));
const meter = (v) => html`<i class="meter"><i style="width:${v == null ? 0 : v.toFixed(1)}%"></i></i>`;

// 能力值是外部数据，和考试成绩分开放，卡片上写明来源。
export function power(db, id) {
  const lang = langOf(db); const a = ability(db, id); const { name, source } = db.abilities;
  if (!a.arena) return html`<span class="power none"><span class="power-top"><em>${name}</em><span>${t(lang, 'none')}</span></span><small>${a.reason}</small></span>`;
  return html`<span class="power"><span class="power-top"><em>${name}</em><b>${pt(a.total, lang)}</b></span>${a.items.map((x) => html`<span class="stat"><em>${x.name}</em>${meter(x.value)}<b>${pt(x.value, lang)}</b></span>`)}<small>${t(lang, 'fromSource', { source: source.name })}</small></span>`;
}

// 五边形雷达图，缺项按 0 画并在旁边的清单里写“暂无”。
export function radar(items, lang = 'zh') {
  const at = (i, r) => { const t0 = (Math.PI * 2 * i) / items.length - Math.PI / 2; return [200 + Math.cos(t0) * r, 172 + Math.sin(t0) * r].map((v) => v.toFixed(1)); };
  const ring = (r) => items.map((_, i) => at(i, r).join(',')).join(' ');
  const label = items.map((x) => `${x.name} ${pt(x.value, lang)}`).join(lang === 'en' ? ', ' : '，');
  return html`<svg class="radar" viewBox="0 0 400 350" role="img" aria-label="${label}">${[30, 60, 90, 120].map((r) => html`<polygon class="ring" points="${ring(r)}"/>`)}${items.map((_, i) => { const [x, y] = at(i, 120); return html`<path class="ring" d="M200 172L${x} ${y}"/>`; })}<polygon class="shape" points="${items.map((x, i) => at(i, (x.value ?? 0) * 1.2).join(',')).join(' ')}"/>${items.map((x, i) => { const [a, b] = at(i, (x.value ?? 0) * 1.2); return html`<circle cx="${a}" cy="${b}" r="4.5"/>`; })}${items.map((x, i) => { const [a, b] = at(i, 146); return html`<text x="${a}" y="${+b + 5}" text-anchor="middle">${x.name}</text>`; })}</svg>`;
}

// 参赛证。big 用在选手页，其余地方是可点的小卡。
export function idCard(db, ctx, id, { big = false } = {}) {
  const lang = langOf(db); const w = who(db, id);
  const inner = html`<span class="card-top"><b>Foil Bench</b><span>${t(lang, 'cardPass')}</span></span><span class="card-face">${mask(w.model, w.color, w.effort.level)}</span>
<span class="card-name">${w.model.name}</span><span class="card-rows"><span><em>${t(lang, 'cardHarness')}</em>${w.harness.name}</span><span><em>${t(lang, 'cardEffort')}</em>${w.effort.name}${pips(w.effort, lang)}</span><span><em>${t(lang, 'cardVendor')}</em>${w.vendor}</span></span>${power(db, id)}
<span class="card-foot">${record(db, id).map((x) => html`<span>${x}</span>`)}</span>`;
  const data = { harness: w.c.harness, vendor: w.model.vendor, effort: w.c.effort, text: `${w.full} ${w.vendor}`.toLowerCase() };
  return big
    ? html`<div class="idcard big" style="--v:${w.color}">${inner}</div>`
    : html`<a class="idcard" style="--v:${w.color}" href="${ctx.url(`contestants/${id}.html`)}" data-item data-harness="${data.harness}" data-vendor="${data.vendor}" data-effort="${data.effort}" data-text="${data.text}">${inner}</a>`;
}

export function whoLink(db, ctx, id) {
  const w = who(db, id);
  return html`<a class="who" href="${ctx.url(`contestants/${id}.html`)}"><span class="who-face">${mask(w.model, w.color, w.effort.level)}</span><span><b>${w.model.name}</b><small>${w.harness.name} · ${w.effort.name}</small></span></a>`;
}

// 灯板：行是选手，列是题目，格子里每行一场，最后一列是得分。
export function matrix(db, ctx, bank, ids) {
  const lang = langOf(db);
  return html`<div class="scroll"><table class="matrix ${bank.tasks.length > 8 ? 'wide' : ''}"><thead><tr><th scope="col">${t(lang, 'colContestant')}</th>${bank.tasks.map((task) => { const tier = tierOf(db, bank.id, task); return html`<th scope="col"><a href="${ctx.url(`tasks/${task}.html`)}">${task}</a><small>${tier.name}</small></th>`; })}<th scope="col" class="r">${t(lang, 'colScore')}</th></tr></thead><tbody>
${ids.map((id) => {
    const s = summary(db, bank.id, id);
    return html`<tr><th scope="row">${whoLink(db, ctx, id)}</th>${bank.tasks.map((task) => {
      const { points } = tierOf(db, bank.id, task); const p = s.perTask.get(task);
      return html`<td>${p ? p.attempts.map((a) => lamps(a.rounds, points, lang)) : html`<span class="none">${t(lang, 'unsat')}</span>`}</td>`;
    })}<td class="r score">${s.attempts.length ? html`<b>${num(s.points)}</b><small>/${s.max}</small>` : html`<small>${t(lang, 'waiting')}</small>`}</td></tr>`;
  })}</tbody></table></div>`;
}

// 考了多少：考满的写“15 题全考完”，整套考过几遍才写取几场平均。
export function coverage(s, lang = 'zh') {
  if (!s.full) return t(lang, 'coveragePartial', { n: s.covered.length, all: s.release.tasks.length });
  const { sittings } = totals(s);
  return `${t(lang, 'coverageFull', { n: s.covered.length })}${sittings === 1 ? '' : sittings ? t(lang, 'coverageAvgN', { n: sittings }) : t(lang, 'coverageAvg')}`;
}

export function costText(run, lang = 'zh') {
  if (run.cost.basis === 'subscription') return run.cost.equivalentUsd ? t(lang, 'subCost', { v: usd(run.cost.equivalentUsd) }) : t(lang, 'subOnly');
  return usd(run.cost.usd);
}

// 小版本：每道题自己数，改了题才加一。
export const revision = (n, lang = 'zh') => t(lang, 'revision', { n });
export const workTask = (db, work) => `${db.by.challenges.get(work.task).name} ${revision(work.revision, langOf(db))}`;
export const stageTag = (work, lang = 'zh') => (work.stage === 'rehearsal' ? html`<span class="tag">${t(lang, 'stageRehearsal')}</span>` : html`<span class="tag solid">${t(lang, 'stageOfficial')}</span>`);

export function workCard(db, ctx, work) {
  const lang = langOf(db); const ch = db.by.challenges.get(work.task); const w = who(db, work.contestant);
  return html`<a class="work" href="${ctx.url(`works/${work.id}.html`)}" data-item data-kind="${ch.kind}" data-rev="${ch.id}@${work.revision}" data-harness="${w.c.harness}" data-vendor="${w.model.vendor}" data-effort="${w.c.effort}" data-text="${`${ch.name} ${work.title} ${w.full}`.toLowerCase()}">
<img src="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" width="900" height="1200" loading="lazy" alt="${t(lang, 'workAlt', { task: ch.name, title: work.title })}"><span class="work-cap"><b>${work.title}</b><small>${workTask(db, work)} · ${w.short} ${stageTag(work, lang)}</small></span></a>`;
}

export { date, duration, num, usd };
