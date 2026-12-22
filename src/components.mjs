import { mask } from './art.mjs';
import { date, duration, html, num, usd } from './lib/html.mjs';
import { summary } from './lib/score.mjs';

const OUT = { pass: ['hit', '修好了'], regression: ['off', '修好了，但碰坏了别处'], fail: ['miss', '没修好'] };

// 一场考试的一排灯：每轮一盏，没用上的机会画成短线。
export function lamps(rounds, chances) {
  const label = rounds.map((o, i) => `第 ${i + 1} 轮${OUT[o][1]}`).join('，');
  return html`<span class="lamps" role="img" aria-label="${label}" title="${label}">${rounds.map((o, i) => html`<i class="lamp ${OUT[o][0]}">${o === 'pass' ? i + 1 : ''}</i>`)}${Array.from({ length: chances - rounds.length }, () => html`<i class="lamp unused"></i>`)}</span>`;
}

export const legend = html`<ul class="legend"><li><i class="lamp hit">1</i>绿灯：修好了，数字是第几轮</li><li><i class="lamp off"></i>白灯：修好了，但碰坏了别处</li><li><i class="lamp miss"></i>不亮：没修好</li></ul>`;

export const tierTag = (tier) => html`<span class="tier" style="--t:${tier.color}">${tier.name}</span>`;

export function pips(effort) {
  return html`<span class="pips" role="img" aria-label="思考强度 ${effort.name}">${[1, 2, 3, 4, 5].map((n) => html`<i class="${effort.level == null ? 'na' : n <= effort.level ? 'on' : ''}"></i>`)}</span>`;
}

export function who(db, id) {
  const c = db.by.contestants.get(id); const model = db.by.models.get(c.model); const harness = db.by.harnesses.get(c.harness); const effort = db.by.efforts.get(c.effort);
  return { c, model, harness, effort, color: db.by.vendors.get(model.vendor).color, full: `${model.name} · ${harness.name} · ${effort.name}`, short: `${model.name} ${effort.name}` };
}

export function record(db, id) {
  const parts = [];
  for (const bank of [...db.banks].reverse()) {
    const s = summary(db, bank.id, id);
    if (s.attempts.length) parts.push(`${bank.id} 得 ${num(s.points)}/${s.max} 分，考了 ${s.covered.length}/${bank.tasks.length} 题`);
    else if (bank.status === 'running' && bank.roster?.includes(id)) parts.push(`${bank.id} 考试中`);
  }
  const works = db.works.filter((w) => w.contestant === id).length;
  if (works) parts.push(`${works} 件作品`);
  if (!parts.length && db.runs.some((r) => r.contestant === id && r.status === 'void')) parts.push('有 1 场作废，没有成绩');
  return parts;
}

// 参赛证。big 用在选手页，其余地方是可点的小卡。
export function idCard(db, ctx, id, { big = false } = {}) {
  const w = who(db, id);
  const inner = html`<span class="card-top"><b>Foil Bench</b><span>参赛证</span></span><span class="card-face">${mask(w.model, w.color, w.effort.level)}</span>
<span class="card-name">${w.model.name}</span><span class="card-rows"><span><em>兵器</em>${w.harness.name}</span><span><em>思考强度</em>${w.effort.name}${pips(w.effort)}</span><span><em>厂商</em>${w.model.vendor}</span></span>
<span class="card-foot">${record(db, id).map((x) => html`<span>${x}</span>`)}</span>`;
  const data = { harness: w.c.harness, vendor: w.model.vendor, effort: w.c.effort, text: `${w.full} ${w.model.vendor}`.toLowerCase() };
  return big
    ? html`<div class="idcard big" style="--v:${w.color}">${inner}</div>`
    : html`<a class="idcard" style="--v:${w.color}" href="${ctx.url(`contestants/${id}.html`)}" data-item data-harness="${data.harness}" data-vendor="${data.vendor}" data-effort="${data.effort}" data-text="${data.text}">${inner}</a>`;
}

export function whoLink(db, ctx, id) {
  const w = who(db, id);
  return html`<a class="who" href="${ctx.url(`contestants/${id}.html`)}"><span class="who-face">${mask(w.model, w.color, w.effort.level)}</span><span><b>${w.model.name}</b><small>${w.harness.name} · ${w.effort.name}</small></span></a>`;
}

// 灯板：行是选手，列是题目，格子里每行一场。
export function matrix(db, ctx, bank, ids) {
  return html`<div class="scroll"><table class="matrix"><thead><tr><th scope="col">选手</th>${bank.tasks.map((t) => { const tier = db.by.tiers.get(db.by.tasks.get(t).tier); return html`<th scope="col"><a href="${ctx.url(`tasks/${t}.html`)}">${t}</a><small>${tier.name}</small></th>`; })}<th scope="col" class="r">得分</th></tr></thead><tbody>
${ids.map((id) => {
    const s = summary(db, bank.id, id);
    return html`<tr><th scope="row">${whoLink(db, ctx, id)}</th>${bank.tasks.map((t) => {
      const chances = db.by.tiers.get(db.by.tasks.get(t).tier).points.length; const p = s.perTask.get(t);
      return html`<td>${p ? p.attempts.map((a) => lamps(a.rounds, chances)) : html`<span class="none" aria-label="${s.attempts.length ? '没考' : '等成绩'}"></span>`}</td>`;
    })}<td class="r score">${s.attempts.length ? html`<b>${num(s.points)}</b><small>/${s.max}</small>` : html`<small>等成绩</small>`}</td></tr>`;
  })}</tbody></table></div>`;
}

export function costText(run) {
  if (run.cost.basis === 'subscription') return run.cost.equivalentUsd ? `订阅内，折算约 ${usd(run.cost.equivalentUsd)}` : '订阅内，没有按量计费';
  return usd(run.cost.usd);
}

export const packTag = (db, work) => html`<span class="tag">${db.by.packs.get(work.pack).name}</span>`;
export const stageTag = (work) => (work.stage === 'rehearsal' ? html`<span class="tag">预演</span>` : html`<span class="tag solid">正式</span>`);

export function workCard(db, ctx, work) {
  const ch = db.by.challenges.get(work.challenge); const w = who(db, work.contestant);
  return html`<a class="work" href="${ctx.url(`works/${work.id}.html`)}" data-item data-kind="${ch.kind}" data-pack="${work.pack}" data-challenge="${ch.id}" data-harness="${w.c.harness}" data-vendor="${w.model.vendor}" data-effort="${w.c.effort}" data-text="${`${ch.name} ${work.title} ${w.full}`.toLowerCase()}">
<img src="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" width="900" height="1200" loading="lazy" alt="${ch.name}：${work.title}"><span class="work-cap"><b>${work.title}</b><small>${ch.name} · ${w.short} ${packTag(db, work)} ${stageTag(work)}</small></span></a>`;
}

export { date, duration, num, usd };
