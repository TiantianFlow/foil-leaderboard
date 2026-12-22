import { mask } from './art.mjs';
import { date, duration, html, num, usd } from './lib/html.mjs';
import { ability } from './lib/ability.mjs';
import { stillIn, summary, totals } from './lib/score.mjs';

const OUT = { pass: ['hit', '修好了'], regression: ['off', '修好了，但碰坏了别处'], fail: ['miss', '没修好'] };

// 一场考试的一排灯：每轮一盏，绿灯里写这题的得分，没用上的机会画成小点。points 是这个等级每一轮通过给几分。
export function lamps(rounds, points) {
  const label = rounds.map((o, i) => `第 ${i + 1} 轮${OUT[o][1]}${o === 'pass' ? `，得 ${points[i]} 分` : ''}`).join('，');
  return html`<span class="lamps" role="img" aria-label="${label}" title="${label}">${rounds.map((o, i) => html`<i class="lamp ${OUT[o][0]}">${o === 'pass' ? points[i] : ''}</i>`)}${Array.from({ length: points.length - rounds.length }, () => html`<i class="lamp unused"></i>`)}</span>`;
}

export const legend = html`<ul class="legend"><li><i class="lamp hit">3</i>绿灯：修好了，数字是得分</li><li><i class="lamp off"></i>白灯：修好了，但碰坏了别处</li><li><i class="lamp miss"></i>不亮：没修好</li><li><i class="lamp unused"></i>小点：已经修好，后面几轮不用考</li><li><i class="none">未考</i>没考这道题</li></ul>`;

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
  for (const bank of [...db.releases].reverse()) {
    const s = summary(db, bank.id, id);
    if (s.attempts.length) parts.push(`${bank.id} 得 ${num(s.points)}/${s.max} 分，${stillIn(db, bank.id, id) ? '还在考，' : ''}考了 ${s.covered.length}/${bank.tasks.length} 题`);
    else if (bank.status === 'running' && bank.roster?.includes(id)) parts.push(`${bank.id} 考试中`);
  }
  const works = db.works.filter((w) => w.contestant === id).length;
  if (works) parts.push(`${works} 件作品`);
  if (!parts.length && db.runs.some((r) => r.contestant === id && r.status === 'void')) parts.push('有 1 场作废，没有成绩');
  return parts;
}

const FMT = { index: (v) => Math.round(v).toLocaleString('en-US'), signed: (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`, usd, count: (v) => Math.round(v).toLocaleString('en-US') };
export const reading = (item) => (item.raw == null ? '暂无' : FMT[item.metric.format](item.raw));
const pt = (v) => (v == null ? '暂无' : Math.round(v));
const meter = (v) => html`<i class="meter"><i style="width:${v == null ? 0 : v.toFixed(1)}%"></i></i>`;

// 能力值是外部数据，和考试成绩分开放，卡片上写明来源。
export function power(db, id) {
  const a = ability(db, id); const { name, source } = db.abilities;
  if (!a.arena) return html`<span class="power none"><span class="power-top"><em>${name}</em><span>暂无</span></span><small>${a.reason}</small></span>`;
  return html`<span class="power"><span class="power-top"><em>${name}</em><b>${pt(a.total)}</b></span>${a.items.map((x) => html`<span class="stat"><em>${x.name}</em>${meter(x.value)}<b>${pt(x.value)}</b></span>`)}<small>数据来自 ${source.name}</small></span>`;
}

// 五边形雷达图，缺项按 0 画并在旁边的清单里写“暂无”。
export function radar(items) {
  const at = (i, r) => { const t = (Math.PI * 2 * i) / items.length - Math.PI / 2; return [200 + Math.cos(t) * r, 172 + Math.sin(t) * r].map((v) => v.toFixed(1)); };
  const ring = (r) => items.map((_, i) => at(i, r).join(',')).join(' ');
  const label = items.map((x) => `${x.name} ${pt(x.value)}`).join('，');
  return html`<svg class="radar" viewBox="0 0 400 350" role="img" aria-label="${label}">${[30, 60, 90, 120].map((r) => html`<polygon class="ring" points="${ring(r)}"/>`)}${items.map((_, i) => { const [x, y] = at(i, 120); return html`<path class="ring" d="M200 172L${x} ${y}"/>`; })}<polygon class="shape" points="${items.map((x, i) => at(i, (x.value ?? 0) * 1.2).join(',')).join(' ')}"/>${items.map((x, i) => { const [a, b] = at(i, (x.value ?? 0) * 1.2); return html`<circle cx="${a}" cy="${b}" r="4.5"/>`; })}${items.map((x, i) => { const [a, b] = at(i, 146); return html`<text x="${a}" y="${+b + 5}" text-anchor="middle">${x.name}</text>`; })}</svg>`;
}

// 参赛证。big 用在选手页，其余地方是可点的小卡。
export function idCard(db, ctx, id, { big = false } = {}) {
  const w = who(db, id);
  const inner = html`<span class="card-top"><b>Foil Bench</b><span>参赛证</span></span><span class="card-face">${mask(w.model, w.color, w.effort.level)}</span>
<span class="card-name">${w.model.name}</span><span class="card-rows"><span><em>兵器</em>${w.harness.name}</span><span><em>思考强度</em>${w.effort.name}${pips(w.effort)}</span><span><em>厂商</em>${w.model.vendor}</span></span>${power(db, id)}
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
  return html`<div class="scroll"><table class="matrix ${bank.tasks.length > 8 ? 'wide' : ''}"><thead><tr><th scope="col">选手</th><th scope="col" class="r sum">得分</th><th scope="col" class="r sum">用时</th><th scope="col" class="r sum">费用</th>${bank.tasks.map((t) => { const tier = db.by.tiers.get(db.by.tasks.get(t).tier); return html`<th scope="col"><a href="${ctx.url(`tasks/${t}.html`)}">${t}</a><small>${tier.name}</small></th>`; })}</tr></thead><tbody>
${ids.map((id) => {
    const s = summary(db, bank.id, id); const t = totals(s); const none = !s.attempts.length; const time = t.seconds == null ? '没有记录' : duration(t.seconds); const cost = t.cost != null ? usd(t.cost) : s.subscription ? '订阅内' : '没有记录';
    const scope = none ? '' : !s.full ? `${s.covered.length} 题合计` : t.sittings > 1 ? `${t.sittings} 场平均` : ''; const small = scope && html`<small>${scope}</small>`;
    return html`<tr><th scope="row">${whoLink(db, ctx, id)}${none ? '' : html`<span class="row-sum"><b>${num(s.points)}/${s.max} 分</b><span>${time}</span><span>${cost}</span>${small}</span>`}</th><td class="r sum score">${s.attempts.length ? html`<b>${num(s.points)}</b><small>/${s.max}</small>` : html`<small>等成绩</small>`}</td><td class="r sum">${none ? '' : html`${time}${small}`}</td><td class="r sum">${none ? '' : html`${cost}${small}`}</td>${bank.tasks.map((t) => {
      const { points } = db.by.tiers.get(db.by.tasks.get(t).tier); const p = s.perTask.get(t);
      return html`<td>${p ? p.attempts.map((a) => lamps(a.rounds, points)) : html`<span class="none">未考</span>`}</td>`;
    })}</tr>`;
  })}</tbody></table></div>`;
}

export function costText(run) {
  if (run.cost.basis === 'subscription') return run.cost.equivalentUsd ? `订阅内，折算约 ${usd(run.cost.equivalentUsd)}` : '订阅内，没有按量计费';
  return usd(run.cost.usd);
}

// 小版本：每道题自己数，改了题才加一。
export const revision = (n) => `第 ${n} 版`;
export const workTask = (db, work) => `${db.by.challenges.get(work.task).name} ${revision(work.revision)}`;
export const NETWORK = { cut: '断网考的', open: '考的时候没断网', unknown: '有没有断网没记录' };
export const stageTag = (work) => (work.stage === 'rehearsal' ? html`<span class="tag">预演</span>` : html`<span class="tag solid">正式</span>`);

export function workCard(db, ctx, work) {
  const ch = db.by.challenges.get(work.task); const w = who(db, work.contestant);
  return html`<a class="work" href="${ctx.url(`works/${work.id}.html`)}" data-item data-kind="${ch.kind}" data-rev="${ch.id}@${work.revision}" data-harness="${w.c.harness}" data-vendor="${w.model.vendor}" data-effort="${w.c.effort}" data-text="${`${ch.name} ${work.title} ${w.full}`.toLowerCase()}">
<img src="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" width="900" height="1200" loading="lazy" alt="${ch.name}：${work.title}"><span class="work-cap"><b>${work.title}</b><small>${workTask(db, work)} · ${w.short} ${stageTag(work)}</small></span></a>`;
}

export { date, duration, num, usd };
