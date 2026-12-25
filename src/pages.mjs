import { hero, logo } from './art.mjs';
import { costText, coverage, date, duration, idCard, lamps, legend, matrix, num, radar, reading, revision, stageTag, tierTag, usd, who, whoLink, workCard, workTask } from './components.mjs';
import { ability } from './lib/ability.mjs';
import { html, json, range, raw } from './lib/html.mjs';
import { t } from './lib/i18n.mjs';
import { attempts, maxPoints, metrics, passRate, progress, rank, record, runsOf, stillIn, summary, taskTable, tierOf, totals } from './lib/score.mjs';

const langOf = (db) => (db?.lang === 'en' ? 'en' : 'zh');
const tx = (db, key, vars) => t(langOf(db), key, vars);
const joinList = (db, items) => items.join(tx(db, 'listJoin'));
const pct = (v) => `${Math.round(v * 100)}%`;
const METRIC_FMT = { points: (v) => num(v), firstPassRate: pct, secondsPerPoint: duration, costPerPoint: usd, seconds: duration, costUsd: usd };
// 按每得 1 分折算的榜，旁边再写整套题一共用了多少。
const PER_POINT = { secondsPerPoint: (t) => duration(t.seconds), costPerPoint: (t) => usd(t.cost) };
const head = (title, lead, extra) => html`<header class="page-head"><h1>${title}</h1>${lead && html`<p class="lead">${lead}</p>`}${extra}</header>`;
const crumbs = (db, ctx, items) => html`<nav class="crumbs" aria-label="${tx(db, 'crumbs')}">${items.map(([label, r]) => (r ? html`<a href="${ctx.url(r)}">${label}</a>` : html`<span>${label}</span>`))}</nav>`;
const boardRoute = (bank, board) => `banks/${bank}-${board}.html`;
const perRound = (db, releaseId, task) => tierOf(db, releaseId, task).points;
const count = (db, n) => (n <= 10 ? tx(db, `count${n}`) : String(n));
const names = (db, tiers) => joinList(db, tiers.map((tier) => tier.name));
const people = (db, bank) => {
  const played = rank(db, bank.id, db.by.boards.get(db.site.defaultBoard)); const ids = [...played.ranked, ...played.rest].map((x) => x.id);
  return [...ids, ...(bank.roster ?? []).filter((x) => !ids.includes(x))];
};
const hardest = (db, bank) => bank.tasks.map((task) => { const a = attempts(db, { release: bank.id, task }); return { t: task, n: a.length, pass: a.filter((x) => x.pass).length }; }).filter((x) => x.n > 2).sort((a, b) => a.pass / a.n - b.pass / b.n)[0];
const finding = (db, bank) => { const h = hardest(db, bank); return h ? tx(db, h.pass ? 'findingSome' : 'findingZero', { task: h.t, n: h.n, pass: h.pass }) : tx(db, 'findingNone', { bank: bank.name }); };

// 还在考的大版本，在成绩上面写一行考到哪了。
const missing = (db, x) => (x.left.length > 3 ? tx(db, 'leftMany', { n: x.left.length }) : tx(db, 'leftSome', { tasks: joinList(db, x.left) }));
function live(db, bank) {
  const p = progress(db, bank.id); if (!p?.asOf) return '';
  return html`<p class="live"><b>${tx(db, 'liveNow')}</b><span>${tx(db, 'liveAsOf', { date: date(p.asOf) })}${p.done.length ? tx(db, 'liveDone', { n: p.done.length }) : tx(db, 'liveNoneDone')}${p.going.map((x) => tx(db, 'liveGoing', { name: who(db, x.id).model.name, left: missing(db, x) }))}${tx(db, 'liveEnd')}</span></p>`;
}

function rankRows(db, ctx, bankId, board, limit) {
  const lang = langOf(db); const { ranked } = rank(db, bankId, board); const fmt = METRIC_FMT[board.metric];
  const top = Math.max(...ranked.map((x) => x.value)); const full = board.metric === 'points' ? maxPoints(db, bankId) : board.metric === 'firstPassRate' ? 1 : top;
  return html`<ol class="ranks">${ranked.slice(0, limit).map((x) => html`<li class="${x.rank === 1 ? 'first' : ''}"><span class="no">${x.rank}</span>${whoLink(db, ctx, x.id)}<span class="bar"><i style="width:${Math.max(2, (x.value / full) * 100).toFixed(1)}%"></i></span><span class="val"><b>${fmt(x.value)}</b>${PER_POINT[board.metric] && html`<small>${tx(db, 'perPoint')}</small>`}<small>${`${board.metric === 'points' ? tx(db, 'fullMarks', { n: full }) : ''}${coverage(x.s, lang)}${PER_POINT[board.metric] ? tx(db, 'totalAlso', { v: PER_POINT[board.metric](totals(x.s)) }) : ''}`.replaceAll(' ', '\u00a0')}</small></span></li>`)}</ol>`;
}

function home(db, ctx) {
  const bank = db.by.releases.get(db.site.defaultRelease); const running = db.releases.filter((b) => b.status !== 'scored' && b.id !== bank.id).reverse(); const h = hardest(db, bank);
  return html`<section class="hero"><div class="in"><div><h1>${tx(db, 'heroTitle')}</h1><p>${tx(db, 'heroLead')}</p>
<p class="actions"><a class="btn light" href="${ctx.url(`banks/${bank.id}.html`)}">${tx(db, 'heroBoard')}</a><a class="btn ghost" href="${ctx.url('rules.html')}">${tx(db, 'heroRules')}</a></p></div></div>${hero(langOf(db))}</section>
<section class="box"><div class="in"><div class="split"><h2>${finding(db, bank)}</h2>${legend(db)}</div>${live(db, bank)}${matrix(db, ctx, bank, people(db, bank))}<p class="more"><a href="${ctx.url(`banks/${bank.id}.html`)}">${tx(db, 'bankAll', { bank: bank.name })}</a>${h && html`<a href="${ctx.url(`tasks/${h.t}.html`)}">${tx(db, 'taskWho', { task: h.t })}</a>`}</p></div></section>
<section class="band"><div class="in"><h2>${tx(db, 'homeBoards')}</h2><p class="lead">${tx(db, 'homeBoardsLead', { bank: bank.name, n: bank.tasks.length, rest: progress(db, bank.id)?.going.length ? tx(db, 'stillRunningSkip') : tx(db, 'incompleteSkip') })}</p><div class="quad">${db.boards.map((b) => html`<div class="mini"><h3><a href="${ctx.url(boardRoute(bank.id, b.id))}">${b.title}</a></h3>${rankRows(db, ctx, bank.id, b, 3)}</div>`)}</div></div></section>
${running.map((b) => html`<section class="box"><div class="in"><div class="split"><h2>${tx(db, 'bankRunning', { bank: b.name })}</h2>${legend(db)}</div><p class="lead">${b.summary}${langOf(db) === 'en' ? ' ' : ''}${finding(db, b)}${tx(db, 'liveEnd')}</p>${live(db, b)}${matrix(db, ctx, b, people(db, b))}<p class="more"><a href="${ctx.url(`banks/${b.id}.html`)}">${tx(db, 'bankAll', { bank: b.name })}</a></p></div></section>`)}
<section class="band"><div class="in"><h2>${tx(db, 'extrasTitle')}</h2><p class="lead">${tx(db, 'extrasLead')}</p><div class="works">${db.works.slice().sort(byDateDesc).slice(0, 8).map((w) => workCard(db, ctx, w))}</div><p class="more"><a href="${ctx.url('works.html')}">${tx(db, 'extrasAll', { n: db.works.length })}</a><a href="${ctx.url('works-compare.html')}">${tx(db, 'extrasCompare')}</a></p></div></section>`;
}
// 正式考的排在预演前面，再按日期从新到旧。
const byDateDesc = (a, b) => (a.stage === 'rehearsal') - (b.stage === 'rehearsal') || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

function rules(db, ctx) {
  const bank = db.by.releases.get(db.site.defaultRelease); const lang = langOf(db);
  const steps = [['step1t', 'step1d'], ['step2t', 'step2d'], ['step3t', 'step3d'], ['step4t', 'step4d'], ['step5t', 'step5d']];
  return html`${head(tx(db, 'rulesTitle'), tx(db, 'rulesLead'), html`<ul class="jump"><li><a href="#tiers">${tx(db, 'jumpTiers')}</a></li><li><a href="#ranking">${tx(db, 'jumpRanking')}</a></li><li><a href="#fair">${tx(db, 'jumpFair')}</a></li><li><a href="#power">${tx(db, 'jumpPower')}</a></li><li><a href="#versions">${tx(db, 'jumpVersions')}</a></li></ul>`)}
<section class="band flush"><div class="in"><h2>${tx(db, 'fiveSteps')}</h2><ol class="steps">${steps.map(([title, detail]) => html`<li><b>${tx(db, title)}</b><p>${tx(db, detail)}</p></li>`)}</ol></div></section>
<section class="box"><div class="in"><h2>${tx(db, 'lampsTitle')}</h2><p class="lead">${tx(db, 'lampsLead')}</p><div class="lampdemo">
<div>${lamps(['pass'], [1], lang)}<b>${tx(db, 'lampPassT')}</b><p>${tx(db, 'lampPassD')}</p></div><div>${lamps(['regression'], [1], lang)}<b>${tx(db, 'lampRegT')}</b><p>${tx(db, 'lampRegD')}</p></div><div>${lamps(['fail'], [1], lang)}<b>${tx(db, 'lampFailT')}</b><p>${tx(db, 'lampFailD')}</p></div></div></div></section>
<section class="band" id="tiers"><div class="in"><h2>${tx(db, 'tiersTitle', { n: count(db, bank.levels.length) })}</h2><p class="lead">${tx(db, 'tiersLead', { extra: otherLevels(db, bank) })}</p><div class="tiers">${bank.levels.map((tier) => {
    const a = attempts(db, { release: bank.id }).filter((x) => x.tier.id === tier.id); const r = passRate(a);
    return html`<article style="--t:${tier.color}"><h3>${tier.name}</h3><p>${tier.blurb}</p><dl><div><dt>${tx(db, 'chance')}</dt><dd>${tx(db, 'roundsN', { n: tier.points.length })}</dd></div><div><dt>${tx(db, 'scoring')}</dt><dd>${tier.points.map((p, i) => html`<span>${tx(db, 'roundScore', { n: i + 1, p })}</span>`)}</dd></div><div><dt>${tx(db, 'defectsN')}</dt><dd>${tx(db, 'defectsCount', { n: range(tier.defects) })}</dd></div><div><dt>${tx(db, 'passRateBank', { bank: bank.id })}</dt><dd>${r == null ? tx(db, 'nobodySat') : html`${pct(r)}<small>${tx(db, 'passOf', { n: a.length, pass: a.filter((x) => x.pass).length })}</small>`}</dd></div></dl></article>`;
  })}</div></div></section>
<section class="band tint" id="ranking"><div class="in cols"><div><h2>${tx(db, 'rankTitle')}</h2><p>${tx(db, 'rankP1')}</p><p>${tx(db, 'rankP2')}</p><p>${tx(db, 'rankP3')}</p></div>
<div><h2>${tx(db, 'timeCostTitle')}</h2><p>${tx(db, 'timeCostP1')}</p><p>${tx(db, 'timeCostP2')}</p><p>${tx(db, 'timeCostP3')}</p></div></div></section>
<section class="band" id="fair"><div class="in cols"><div><h2>${tx(db, 'fairTitle')}</h2><ul class="plain"><li>${tx(db, 'fair1')}</li><li>${tx(db, 'fair2')}</li><li>${tx(db, 'fair3')}</li><li>${tx(db, 'fair4')}</li></ul></div>
<div><h2>${tx(db, 'lockedTitle')}</h2><p>${tx(db, 'lockedP1')}</p><p>${tx(db, 'lockedP2')}</p></div></div></section>
${powerRules(db)}
<section class="band" id="versions"><div class="in"><h2>${tx(db, 'versionsTitle')}</h2><p class="lead">${tx(db, 'versionsLead')}</p>
<div class="cols version-intro"><p>${tx(db, 'versionsP1')}</p>
<p>${tx(db, 'versionsP2')}</p></div><div class="versions">${[...db.releases].reverse().map((b) => html`<a href="${ctx.url(`banks/${b.id}.html`)}"><b>${b.id}</b><span>${b.summary}</span><small>${menu(db, b)}</small><small>${tx(db, 'fullScore', { n: maxPoints(db, b.id), status: b.status === 'scored' ? tx(db, 'scored') : progress(db, b.id)?.asOf ? tx(db, 'stillPartial') : tx(db, 'stillRunning') })}</small></a>`)}</div></div></section>`;
}

// 别的大版本等级分得不一样，就补一句；一样的不写。
function otherLevels(db, bank) {
  const key = (b) => names(db, b.levels); const rest = [...db.releases].reverse().filter((b) => key(b) !== key(bank));
  return [...new Set(rest.map(key))].map((k) => { const same = rest.filter((b) => key(b) === k); return tx(db, 'otherLevels', { banks: joinList(db, same.map((b) => b.id)), n: count(db, same[0].levels.length), names: k }); }).join('');
}

// 一个大版本的清单，写成一句话。
const itemName = (db, id) => db.by.challenges.get(id)?.name ?? id;
function menu(db, b) {
  if (b.archive) return tx(db, 'menuArchive', { n: b.tasks.length });
  const visual = b.visuals.length ? tx(db, 'menuVisual', { n: b.visuals.length, names: b.visuals.map((x) => itemName(db, x.id)).join(tx(db, 'nameJoin')) }) : '';
  const newer = [...new Set(b.list.map((x) => x.revision))].filter((n) => n > 1).sort().map((n) => tx(db, 'menuNewer', { tasks: joinList(db, b.list.filter((x) => x.revision === n).map((x) => itemName(db, x.id))), rev: revision(n, langOf(db)) }));
  return tx(db, 'menuCode', { n: b.tasks.length, visual, revs: newer.length ? `${newer.join(tx(db, 'sentenceJoin'))}${tx(db, 'sentenceJoin')}${tx(db, 'menuRest')}` : tx(db, 'menuAllFirst') });
}
const tick = (db, { metric }, v) => reading({ raw: v, metric }, langOf(db));
const credit = (db) => {
  const { source } = db.abilities; const v = db.abilityValues; const days = [...new Set(Object.values(v.metrics).map((m) => m.published))].sort();
  const licenseUrl = langOf(db) === 'en' ? source.licenseUrl.replace('deed.zh-hans', 'deed.en') : source.licenseUrl;
  const published = days.map(date).join(tx(db, 'listJoin')); const fetched = date(v.fetched);
  return langOf(db) === 'en'
    ? html`Data from ${source.name}’s public dataset <a href="${source.datasetUrl}">${source.dataset}</a>, used under <a href="${licenseUrl}">${source.license}</a>. The 0–100 scores are our conversion. ${source.name} published ${published}; we read the data on ${fetched}.`
    : html`数据来自 ${source.name} 的公开数据集 <a href="${source.datasetUrl}">${source.dataset}</a>，按 <a href="${licenseUrl}">${source.license}</a> 使用，0 到 100 的分是我们换算的。${source.name} 发布于 ${published}，我们读取于 ${fetched}。`;
};
function powerRules(db) {
  const { name, items, source, match } = db.abilities;
  return html`<section class="band tint" id="power"><div class="in"><h2>${tx(db, 'powerTitle')}</h2><p class="lead">${tx(db, 'powerLead')}</p>
<div class="cols power-intro"><p>${langOf(db) === 'en' ? html`The checkup comes from <a href="${source.url}">${source.name}</a>: real users put these models to work, and it records whether the job finished, how often the user had to correct it, and what it cost. We take five of those readings, scale them to 0–100, and combine them into ${name}.` : html`体检是 <a href="${source.url}">${source.name}</a> 做的：真实用户拿这些模型干活，它记下活办成没有、被纠正了几回、花了多少钱。我们挑出五项，换算成 0 到 100 分，再按占比合成一个${name}。`}</p>
<p>${tx(db, 'powerP2', { all: db.contestants.length, hit: Object.keys(match).length })}</p></div>
<ul class="power-table">${items.map((x) => html`<li><b>${x.name}</b><span>${x.about}<small>${x.metric.label}</small></span><span><small>${tx(db, 'powerShare', { name })}</small>${x.weight}%</span><span><small>${tx(db, 'powerScale')}</small>${tick(db, x, x.scale.zero)} → ${tick(db, x, x.scale.full)}</span><span><small>${tx(db, 'powerExam')}</small>${x.exam}</span></li>`)}</ul>
<p class="note">${tx(db, 'powerNote', { source: source.name, name })}</p><p class="note">${credit(db)}</p></div></section>`;
}

const bankTabs = (db, ctx, bank, board) => html`<nav class="tabs" aria-label="${tx(db, 'bankTabs')}">${[...db.releases].reverse().map((b) => html`<a href="${ctx.url(board ? boardRoute(b.id, board.id) : `banks/${b.id}.html`)}" ${b.id === bank.id ? raw('aria-current="page"') : ''}>${b.id}</a>`)}</nav>`;
const boardTabs = (db, ctx, bank, board) => html`<nav class="tabs boards" aria-label="${tx(db, 'boardTabs')}"><a href="${ctx.url(`banks/${bank.id}.html`)}" ${board ? '' : raw('aria-current="page"')}>${tx(db, 'lightBoard')}</a>${db.boards.map((b) => html`<a href="${ctx.url(boardRoute(bank.id, b.id))}" ${board?.id === b.id ? raw('aria-current="page"') : ''}>${b.name}</a>`)}</nav>`;

function bankPage(db, ctx, bank) {
  const lang = langOf(db); const all = attempts(db, { release: bank.id }); const runs = runsOf(db, bank.id).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return html`${head(bank.name, bank.summary, html`<div class="tabrow">${bankTabs(db, ctx, bank)}${boardTabs(db, ctx, bank)}</div>`)}
<section class="box"><div class="in"><div class="split"><h2>${finding(db, bank)}</h2>${legend(db)}</div>${live(db, bank)}${matrix(db, ctx, bank, people(db, bank))}</div></section>
<section class="band"><div class="in"><h2>${tx(db, 'tasksTitle')}</h2><p class="lead">${menu(db, bank)}<a href="${ctx.url('rules.html', null, 'versions')}">${tx(db, 'howRevisions')}</a></p><div class="gradient">${bank.levels.map((tier) => {
    const a = all.filter((x) => x.tier.id === tier.id); const r = passRate(a);
    return html`<div class="grow"><span>${tierTag(tier)}</span><span class="tasks">${bank.tasks.filter((x) => tierOf(db, bank.id, x).id === tier.id).map((x) => html`<a href="${ctx.url(`tasks/${x}.html`)}">${x}</a>`)}</span><span class="bar"><i style="width:${r == null ? 0 : Math.max(1, r * 100)}%;background:${tier.color}"></i></span><span class="val">${r == null ? html`<small>${tx(db, 'waiting')}</small>` : html`<b>${pct(r)}</b><small>${tx(db, 'passCount', { n: a.length, pass: a.filter((x) => x.pass).length })}</small>`}</span></div>`;
  })}${bank.visuals.length ? html`<div class="grow visual"><span><span class="tier" style="--t:var(--ink)">${tx(db, 'visual')}</span></span><span class="tasks">${bank.visuals.map((x) => html`<a href="${ctx.url('works.html', { rev: `${x.id}@${x.revision}` })}">${itemName(db, x.id)}</a>`)}</span><span class="val"><small>${tx(db, 'unscored')}</small></span></div>` : ''}</div>${bank.notes.map((n) => html`<p class="note">${n}</p>`)}
<p class="note">${tx(db, 'codebaseNote', { lines: bank.codebase.lines.toLocaleString('en-US'), files: bank.codebase.files, tests: bank.codebase.regressionTests, date: date(bank.opened) })}</p></div></section>
${runs.length ? html`<section class="band tint"><div class="in"><h2>${tx(db, 'eachRun')}</h2>${runTable(db, ctx, runs, { home: bank.id })}</div></section>` : html`<section class="band tint"><div class="in"><h2>${tx(db, 'rosterTitle')}</h2><div class="cards six">${(bank.roster ?? []).map((id) => idCard(db, ctx, id))}</div></div></section>`}`;
}

function runTable(db, ctx, runs, { solo, home } = {}) {
  const lang = langOf(db);
  return html`<ul class="runs">${runs.map((r) => html`<li id="${r.id}" class="${r.status}">${solo ? html`<b class="run-bank"><a href="${ctx.url(`banks/${r.release}.html`)}">${r.release}</a></b>` : whoLink(db, ctx, r.contestant)}<span class="run-tasks">${r.results.map((x) => html`<a href="${ctx.url(`tasks/${x.task}.html`)}">${x.task}${lamps(x.rounds, perRound(db, home ?? r.release, x.task), lang)}</a>`)}</span>
<span class="run-meta"><span>${date(r.date)}</span>${r.status === 'valid' && html`<span>${tx(db, 'timeUsed', { v: duration(r.seconds) })}</span><span>${costText(r, lang)}</span>`}</span>${r.note && html`<p>${r.note}</p>`}</li>`)}</ul>`;
}

function boardPage(db, ctx, bank, board) {
  const lang = langOf(db); const { ranked, rest } = rank(db, bank.id, board); const fmt = METRIC_FMT[board.metric];
  const going = progress(db, bank.id)?.going ?? []; const still = (x) => going.find((y) => y.id === x.id);
  const why = (x) => (still(x) ? tx(db, 'whyGoing', { covered: x.s.covered.length, all: bank.tasks.length, left: missing(db, still(x)) }) : !x.s.full ? tx(db, 'whyPartial', { tasks: joinList(db, x.s.covered) }) : x.s.subscription ? (x.s.cost != null ? tx(db, 'whySubCost', { n: x.s.cost.toFixed(2) }) : tx(db, 'whySub')) : tx(db, 'whyMissing'));
  const partial = (x) => (x.value == null ? (x.s.subscription && board.metric === 'costPerPoint' ? tx(db, 'noTaskCost') : tx(db, 'noScore')) : board.metric === 'points' ? tx(db, 'pointsOf', { v: num(x.value), max: x.s.max }) : !PER_POINT[board.metric] ? fmt(x.value) : tx(db, 'perPointVal', { v: fmt(x.value) }));
  return html`${head(board.title, board.explain, html`<div class="tabrow">${bankTabs(db, ctx, bank, board)}${boardTabs(db, ctx, bank, board)}</div>`)}
<section class="band flush"><div class="in">${live(db, bank)}${ranked.length ? rankRows(db, ctx, bank.id, board) : html`<div class="empty"><h2>${tx(db, 'pendingTitle')}</h2><p>${tx(db, 'pendingLead', { bank: bank.name })}</p><div class="cards six">${(bank.roster ?? []).map((id) => idCard(db, ctx, id))}</div></div>`}</div></section>
${board.records && ranked.length ? html`<section class="box"><div class="in"><h2>${board.records.title}</h2><ul class="records">${bank.tasks.map((task) => {
    const x = record(db, bank.id, task, board.records.metric); const n = attempts(db, { release: bank.id, task }).filter((y) => y.pass).length;
    return html`<li><a href="${ctx.url(`tasks/${task}.html`)}">${task}</a>${tierTag(tierOf(db, bank.id, task))}<b>${x ? METRIC_FMT[board.records.metric](x[board.records.metric]) : tx(db, 'noRecord')}</b>${x ? whoLink(db, ctx, x.contestant) : ''}<small>${tx(db, 'passSittings', { n })}</small></li>`;
  })}</ul></div></section>` : ''}
${rest.length ? html`<section class="band"><div class="in"><h2>${going.length ? tx(db, 'stillUnranked') : tx(db, 'incompleteUnranked')}</h2><p class="lead">${going.length ? tx(db, 'stillLead') : ''}${tx(db, 'compareTwo')}<a href="${ctx.url('duel.html')}">${tx(db, 'duelLink')}</a>${tx(db, 'liveEnd')}</p><ul class="partial">${rest.map((x) => html`<li>${whoLink(db, ctx, x.id)}<span>${why(x)}</span><b>${partial(x)}</b></li>`)}</ul></div></section>` : ''}`;
}

// 考过这道题的大版本，有成绩的在前，新的在前。题目页的等级按第一个写。
const banksOf = (db, task) => { const sat = (b) => attempts(db, { release: b.id, task: task.id }).length > 0; return db.releases.filter((b) => b.tasks.includes(task.id)).reverse().sort((a, b) => sat(b) - sat(a)); };

function taskPage(db, ctx, task) {
  const lang = langOf(db); const banks = banksOf(db, task); const tier = tierOf(db, banks[0].id, task.id); const all = attempts(db, { release: banks[0].id, task: task.id }); const r = passRate(all);
  const sib = db.tasks.filter((item) => tierOf(db, banks[0].id, item.id)?.id === tier.id && item.id !== task.id);
  const differs = (b) => { const level = tierOf(db, b.id, task.id); return level.id === tier.id && String(level.points) === String(tier.points) ? '' : tx(db, 'differs', { tier: level.name, n: level.points.length, max: Math.max(...level.points) }); };
  return html`${crumbs(db, ctx, [[tx(db, 'crumbBank'), 'rules.html'], ...banks.slice(0, 1).map((b) => [b.name, `banks/${b.id}.html`]), [task.id]])}
${head(task.id, tx(db, 'taskLead', { tier: tier.name, n: tier.points.length, scores: tier.points.map((p, i) => tx(db, 'roundFix', { n: i + 1, p })).join(tx(db, 'sentenceJoin')) }), html`<div class="facts"><div><b>${all.length}</b><span>${tx(db, 'sittings')}${all.length ? tx(db, 'sittingsBank', { bank: banks[0].id }) : ''}</span></div><div><b>${r == null ? '–' : pct(r)}</b><span>${tx(db, 'passRate')}</span></div><div><b>${all.filter((x) => x.rounds[0] === 'pass').length}</b><span>${tx(db, 'firstPassN')}</span></div><div><b>${all.reduce((a, x) => a + x.rounds.filter((o) => o === 'regression').length, 0)}</b><span>${tx(db, 'whiteN')}</span></div></div>`)}
${banks.map((b) => { const rows = taskTable(db, b.id, task.id); return html`<section class="band ${rows.length ? '' : 'tint'}"><div class="in"><h2><a href="${ctx.url(`banks/${b.id}.html`)}">${b.name}</a></h2>${!b.archive && html`<p class="lead">${tx(db, 'usedRev', { task: task.id, rev: revision(b.revisions.get(task.id), lang) })}${b.revisions.get(task.id) === banks[0].revisions.get(task.id) ? '' : tx(db, 'otherRev', { bank: banks[0].id })}${differs(b)}</p>`}${b.archive && differs(b) && html`<p class="lead">${differs(b)}</p>`}${rows.length ? html`<div class="box inset"><ul class="taskrows">${rows.map((x) => html`<li>${whoLink(db, ctx, x.id)}<span class="att">${x.attempts.map((a) => lamps(a.rounds, perRound(db, b.id, task.id), lang))}</span><span><b>${num(x.points)}</b><small>${tx(db, 'pointsMax', { n: perRound(db, b.id, task.id)[0] })}</small></span><span><small>${tx(db, 'timeLabel')}</small>${duration(x.seconds)}</span><span><small>${tx(db, 'costLabel')}</small>${x.attempts.every((a) => a.run.cost.basis === 'subscription') ? tx(db, 'subOnly') : usd(x.cost)}</span></li>`)}</ul></div>` : html`<p class="lead">${tx(db, 'pendingResults')}</p>`}</div></section>`; })}
<section class="band"><div class="in"><h2>${tx(db, 'promptLocked')}</h2><p class="lead">${lang === 'en' ? 'Publishing it would let later models memorise it. ' : '一公开就会被背下来。'}<a href="${ctx.url('rules.html')}">${tx(db, 'promptHow')}</a>${lang === 'en' ? '. Other ' : '。同是'}${tier.name}${lang === 'en' ? ' tasks: ' : '题的还有'}${sib.map((item, i) => html`${i ? tx(db, 'listJoin') : ' '}<a href="${ctx.url(`tasks/${item.id}.html`)}">${item.id}</a>`)}${lang === 'en' ? '.' : '。'}</p></div></section>`;
}

const filters = (db, groups, target, total, unit) => html`<form class="filters" data-filter="${target}"><label class="search"><span>${tx(db, 'search')}</span><input id="q-${target}" name="text" type="search" autocomplete="off" placeholder="${tx(db, 'searchPeople')}"></label>${groups.map(([key, name, opts]) => opts.length > 1 && html`<fieldset><legend>${name}</legend><label class="chip"><input type="radio" name="${key}" value="" checked><span>${tx(db, 'filterAll')}</span></label>${opts.map(([v, label]) => html`<label class="chip"><input type="radio" name="${key}" value="${v}"><span>${label}</span></label>`)}</fieldset>`)}<p class="count" aria-live="polite"><b data-count>${total}</b> ${unit}</p></form>`;
const used = (db, table, ids) => db[table].filter((x) => ids.includes(x.id)).map((x) => [x.id, x.name ?? x.id]);
const usedVendors = (db, ids) => db.vendors.filter((x) => ids.includes(x.id)).map((x) => [x.id, db.lang === 'en' ? x.name : x.id]);

function contestants(db, ctx) {
  const cs = db.contestants;
  const weight = (id) => Math.max(0, ...db.releases.map((b) => { const s = summary(db, b.id, id); return s.covered.length ? s.covered.length / b.tasks.length + s.points / s.max / 10 : 0; }));
  const list = cs.map((c) => c.id).sort((a, b) => weight(b) - weight(a));
  return html`${head(tx(db, 'contestantsTitle'), html`${tx(db, 'contestantsLead', { power: db.abilities.name, source: db.abilities.source.name })}<a href="${ctx.url('rules.html', null, 'power')}">${tx(db, 'powerHow')}</a>${tx(db, 'liveEnd')}`, filters(db, [['harness', tx(db, 'filterHarness'), used(db, 'harnesses', cs.map((c) => c.harness))], ['vendor', tx(db, 'filterVendor'), usedVendors(db, cs.map((c) => db.by.models.get(c.model).vendor))], ['effort', tx(db, 'filterEffort'), used(db, 'efforts', cs.map((c) => c.effort))]], 'contestants', cs.length, tx(db, 'unitPeople')))}
<section class="band flush"><div class="in"><div class="cards" id="contestants">${list.map((id) => idCard(db, ctx, id))}</div><p class="empty-msg" hidden>${tx(db, 'noContestants')}</p></div></section>`;
}

function contestantPage(db, ctx, c) {
  const lang = langOf(db); const w = who(db, c.id); const runs = db.runs.filter((r) => r.contestant === c.id && r.status === 'valid').sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)); const works = db.works.filter((x) => x.contestant === c.id);
  const twins = db.contestants.filter((x) => x.model === c.model && x.id !== c.id);
  const waiting = db.releases.filter((b) => b.status !== 'scored' && b.roster?.includes(c.id) && !attempts(db, { release: b.id, contestant: c.id }).length);
  return html`${crumbs(db, ctx, [[tx(db, 'crumbContestants'), 'contestants.html'], [w.short]])}
<section class="profile"><div class="in">${idCard(db, ctx, c.id, { big: true })}<div><h1>${w.model.name}</h1><p class="lead">${tx(db, 'enteredWith', { harness: w.harness.name, effort: w.effort.name })}</p>
${db.releases.slice().reverse().map((b) => { const s = summary(db, b.id, c.id); if (!s.attempts.length) return ''; return html`<div class="facts"><div><b>${num(s.points)}<small>/${s.max}</small></b><span>${tx(db, 'scoreOf', { bank: b.id })}</span></div><div><b>${s.covered.length}<small>/${b.tasks.length}</small></b><span>${tx(db, 'tasksSat')}</span></div><div><b>${pct(metrics.firstPassRate(s))}</b><span>${tx(db, 'firstPassRate')}</span></div></div><p class="ranklines">${s.full ? db.boards.map((board) => { const x = rank(db, b.id, board).ranked.find((y) => y.id === c.id); return x && html`<a href="${ctx.url(boardRoute(b.id, board.id))}">${tx(db, 'boardRank', { board: board.name, n: x.rank })}</a>`; }) : html`<span>${stillIn(db, b.id, c.id) ? tx(db, 'stillContestant', { bank: b.id, left: missing(db, stillIn(db, b.id, c.id)) }) : tx(db, 'notFull', { n: b.tasks.length, bank: b.id })}</span>`}</p>`; })}
${waiting.map((b) => html`<p class="ranklines"><a href="${ctx.url(`banks/${b.id}.html`)}">${tx(db, 'waitingBank', { bank: b.name })}</a></p>`)}
<p class="actions">${runs.some((r) => r.status === 'valid') && html`<a class="btn" href="${ctx.url('duel.html', { a: c.id })}" data-set-a="${c.id}">${tx(db, 'findRival')}</a>`}</p></div></div></section>
${powerSection(db, ctx, c.id)}
${runs.length ? html`<section class="box"><div class="in"><h2>${tx(db, 'runHistory')}</h2>${runTable(db, ctx, runs, { solo: true })}</div></section>` : ''}
${works.length ? html`<section class="band"><div class="in"><h2>${tx(db, 'worksTitle')}</h2><div class="works">${works.map((x) => workCard(db, ctx, x))}</div></div></section>` : ''}
${twins.length ? html`<section class="band"><div class="in"><h2>${tx(db, 'sameModel')}</h2><div class="cards">${twins.map((x) => idCard(db, ctx, x.id))}</div></div></section>` : ''}`;
}

function powerSection(db, ctx, id) {
  const lang = langOf(db); const a = ability(db, id); const { name, source } = db.abilities;
  if (!a.arena) return html`<section class="band tint"><div class="in"><h2>${tx(db, 'powerNone', { name })}</h2><p class="lead">${tx(db, 'powerNoneLead', { reason: a.reason })}</p><p class="note"><a href="${ctx.url('rules.html', null, 'power')}">${tx(db, 'powerHowLink')}</a></p></div></section>`;
  return html`<section class="band tint"><div class="in"><h2>${a.total == null ? tx(db, 'powerNone', { name }) : `${name} ${Math.round(a.total)}`}</h2><p class="lead">${tx(db, 'powerLeadCard')}</p><div class="powerwrap">${radar(a.items, lang)}<ul class="power-table own">${a.items.map((x) => html`<li><b>${x.name}</b><span>${x.about}<small>${x.metric.label}</small></span><span><small>${tx(db, 'arenaReading', { source: source.name })}</small>${reading(x, lang)}</span><span class="pts">${x.value == null ? tx(db, 'none') : Math.round(x.value)}</span></li>`)}</ul></div>
<p class="note">${tx(db, 'arenaMatch', { source: source.name, name: a.arena })}${credit(db)}<a href="${ctx.url('rules.html', null, 'power')}">${tx(db, 'convertRules')}</a></p></div></section>`;
}

export function exportData(db) {
  const contestants = Object.fromEntries(db.contestants.map((c) => { const w = who(db, c.id); return [c.id, { model: w.model.name, vendor: w.vendor, harness: w.harness.name, effort: w.effort.name, color: w.color }]; }));
  const banks = Object.fromEntries(db.releases.map((b) => [b.id, { name: b.name, status: b.status, tasks: b.tasks, tiers: Object.fromEntries([...b.tiers].map(([task, tier]) => [task, { name: tier.name, points: tier.points }])), contestants: Object.fromEntries(db.contestants.map((c) => [c.id, summary(db, b.id, c.id)]).filter(([, s]) => s.attempts.length).map(([id, s]) => [id, Object.fromEntries([...s.perTask].map(([task, p]) => [task, { points: p.points, attempts: p.attempts.map((a) => ({ rounds: a.rounds, points: a.points, seconds: a.seconds ?? null, costUsd: a.costUsd ?? null, date: a.run.date })) }]))])) }]));
  return { contestants, banks };
}

function duel(db, ctx) {
  const data = exportData(db); const active = db.contestants.filter((c) => Object.values(data.banks).some((b) => b.contestants[c.id])); const banks = db.releases.filter((b) => Object.keys(data.banks[b.id].contestants).length).reverse(); const [a, b] = db.site.featuredDuel;
  const opts = (sel) => active.map((c) => html`<option value="${c.id}" ${c.id === sel ? raw('selected') : ''}>${who(db, c.id).full}</option>`);
  const links = Object.fromEntries([...active.map((c) => [c.id, ctx.url(`contestants/${c.id}.html`)]), ...db.tasks.map((task) => [task.id, ctx.url(`tasks/${task.id}.html`)])]);
  const ui = Object.fromEntries(['samePerson', 'noShared', 'sharedN', 'pointsN', 'seconds', 'minutes', 'hours', 'noRecordValue', 'tie', 'duelAvg', 'lampHit', 'lampOff', 'lampMiss', 'lampRound', 'lampScore'].map((k) => [k, tx(db, k)]));
  return html`${head(tx(db, 'duelTitle'), tx(db, 'duelLead'))}
<section class="duel" data-duel><div class="sides"><div class="red"><label for="duel-a">${tx(db, 'redSide')}</label><select id="duel-a">${opts(a)}</select></div><div class="green"><label for="duel-b">${tx(db, 'greenSide')}</label><select id="duel-b">${opts(b)}</select></div></div>
<div class="duel-bank" ${banks.length < 2 ? raw('hidden') : ''}><label for="duel-bank">${tx(db, 'bankLabel')}</label><select id="duel-bank">${banks.map((x) => html`<option value="${x.id}">${x.name}</option>`)}</select></div>
<div class="faces">${active.map((c) => html`<template data-face="${c.id}">${whoLink(db, ctx, c.id)}</template>`)}</div><div data-out aria-live="polite"></div><script type="application/json">${json({ ...data, links, ui, lang: langOf(db) })}</script></section>`;
}

function works(db, ctx) {
  const cs = db.works.map((w) => db.by.contestants.get(w.contestant));
  return html`${head(tx(db, 'worksTitle'), tx(db, 'worksLead'), filters(db, [['kind', tx(db, 'filterKind'), used(db, 'kinds', db.works.map((w) => db.by.challenges.get(w.task).kind))], ['rev', tx(db, 'filterRev'), [...new Map(db.works.map((w) => [`${w.task}@${w.revision}`, workTask(db, w)])).entries()].sort((a, b) => a[0].localeCompare(b[0]))], ['vendor', tx(db, 'filterVendor'), usedVendors(db, cs.map((c) => db.by.models.get(c.model).vendor))], ['effort', tx(db, 'filterEffort'), used(db, 'efforts', cs.map((c) => c.effort))]], 'works', db.works.length, tx(db, 'unitWorks')))}
<section class="band flush"><div class="in"><div class="works" id="works">${db.works.slice().sort(byDateDesc).map((w) => workCard(db, ctx, w))}</div><p class="empty-msg" hidden>${tx(db, 'noWorks')}</p><p class="more"><a class="btn" href="${ctx.url('works-compare.html')}">${tx(db, 'compareCta')}</a></p>
${db.works.some((w) => w.stage === 'rehearsal') ? html`<p class="note">${tx(db, 'rehearsalNote')}</p>` : ''}</div></section>
<section class="band tint"><div class="in cols">${db.challenges.map((c) => html`<div><h2>${c.name}</h2><p>${c.brief}</p></div>`)}</div></section>`;
}

function player(db, ctx, work, ch) {
  const lang = langOf(db);
  return ch.kind === 'game'
    ? html`<div class="frame"><button class="play" type="button" data-game="${ctx.asset(`works/${work.id}/${work.game}`)}${lang === 'en' ? '?lang=en' : ''}" data-title="${work.title}"><img src="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" width="900" height="1200" alt="${tx(db, 'titleAlt', { title: work.title })}"><span>${tx(db, 'playNow')}</span></button></div>`
    : html`<div class="frame"><video controls muted loop playsinline preload="none" poster="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" src="${ctx.asset(`works/${work.id}/${work.film}`)}"></video></div>`;
}

function workPage(db, ctx, work) {
  const lang = langOf(db); const ch = db.by.challenges.get(work.task); const rivals = db.works.filter((x) => x.task === work.task && x.id !== work.id);
  return html`${crumbs(db, ctx, [[tx(db, 'worksTitle'), 'works.html'], [work.title]])}<section class="stage"><div class="in">${player(db, ctx, work, ch)}<div class="about"><h1>${work.title}</h1><p class="lead">${workTask(db, work)} ${stageTag(work, lang)}</p>${whoLink(db, ctx, work.contestant)}
${work.quote && html`<blockquote>${work.quote}<cite>${tx(db, 'modelNote')}</cite></blockquote>`}${work.spoiler && html`<details><summary>${tx(db, 'spoilerSummary')}</summary><p>${work.spoiler}</p></details>`}
<p>${ch.brief}</p>${ch.kind === 'game' ? html`<p class="note">${tx(db, 'gameHint')}</p>` : html`<p class="note">${tx(db, 'filmHint')}</p>`}${work.stage === 'rehearsal' && html`<p class="note">${tx(db, 'rehearsalWork')}</p>`}
${rivals.length ? html`<p class="actions"><a class="btn" href="${ctx.url('works-compare.html', { a: work.id, b: rivals[0].id })}" data-set-a="${work.id}">${tx(db, 'compareOther')}</a></p>` : ''}</div></div></section>
<section class="band"><div class="in"><h2>${tx(db, 'shotsTitle')}</h2><div class="shots">${work.shots.map((s) => html`<figure><img src="${ctx.asset(`works/${work.id}/${s}.webp`)}" width="900" height="1200" loading="lazy" alt="${ch.shots.find((x) => x.id === s).name}"><figcaption>${ch.shots.find((x) => x.id === s).name}</figcaption></figure>`)}</div></div></section>
${rivals.length ? html`<section class="band tint"><div class="in"><h2>${tx(db, 'sameTaskWorks')}</h2><div class="works">${rivals.map((x) => workCard(db, ctx, x))}</div></div></section>` : ''}`;
}

function worksCompare(db, ctx) {
  const lang = langOf(db);
  const items = db.works.slice().sort(byDateDesc).map((w) => { const ch = db.by.challenges.get(w.task); const p = who(db, w.contestant); const base = ctx.asset(`works/${w.id}/`); return { id: w.id, challenge: ch.id, title: w.title, by: p.full, stage: w.stage === 'rehearsal' ? tx(db, 'stageRehearsal') : tx(db, 'stageOfficial'), revision: w.revision, version: workTask(db, w), url: ctx.url(`works/${w.id}.html`), shots: Object.fromEntries(w.shots.map((s) => [s, `${base}${s}.webp`])), game: w.game && `${base}${w.game}${lang === 'en' ? '?lang=en' : ''}`, film: w.film && base + w.film }; });
  const chs = db.challenges.filter((c) => items.some((i) => i.challenge === c.id));
  const ui = Object.fromEntries(['play', 'playFilm', 'playNow', 'noShot', 'mixedRev', 'optionRev'].map((k) => [k, tx(db, k)]));
  return html`${head(tx(db, 'compareTitle'), tx(db, 'compareLead'))}
<section class="compare" data-compare><div class="in"><nav class="tabs" data-challenges aria-label="${tx(db, 'compareTasks')}">${chs.map((c, i) => html`<button type="button" data-ch="${c.id}" aria-pressed="${i === 0}">${c.name}</button>`)}</nav><div class="tabs boards" data-views aria-label="${tx(db, 'compareViews')}"></div>
<div class="pair"><div><label class="sr" for="cmp-a">${tx(db, 'leftWork')}</label><select id="cmp-a"></select><div class="frame" data-slot="a"></div><p data-cap="a"></p></div><div><label class="sr" for="cmp-b">${tx(db, 'rightWork')}</label><select id="cmp-b"></select><div class="frame" data-slot="b"></div><p data-cap="b"></p></div></div><p class="note" data-revs hidden></p></div>
<script type="application/json">${json({ items, challenges: chs.map((c) => ({ id: c.id, kind: c.kind, shots: c.shots })), ui, lang })}</script></section>`;
}

function notFound(db, ctx) { return html`${head(tx(db, 'notFoundTitle'), tx(db, 'notFoundLead'))}<section class="band flush"><div class="in"><p class="actions"><a class="btn" href="${ctx.url('index.html')}">${tx(db, 'backHome')}</a></p></div></section>`; }

export function pages(db) {
  const def = `${db.site.defaultRelease}`; const p = (route, title, description, render, nav) => ({ route, title, description, render: (ctx) => render(ctx), nav });
  return [
    p('index.html', '', db.site.description, (c) => home(db, c), 'home'),
    p('rules.html', tx(db, 'rulesTitle'), tx(db, 'rulesDesc', { n: count(db, db.by.releases.get(def).levels.length) }), (c) => rules(db, c), 'rules'),
    ...db.releases.flatMap((b) => [p(`banks/${b.id}.html`, b.name, `${b.summary}${langOf(db) === 'en' ? ' ' : ''}${finding(db, b)}${tx(db, 'liveEnd')}`, (c) => bankPage(db, c, b), 'boards'), ...db.boards.map((x) => p(boardRoute(b.id, x.id), `${b.id} ${x.title}`, x.explain, (c) => boardPage(db, c, b, x), 'boards'))]),
    ...db.tasks.map((task) => p(`tasks/${task.id}.html`, tx(db, 'taskTitle', { task: task.id, tier: tierOf(db, banksOf(db, task)[0].id, task.id).name }), tx(db, 'taskDesc', { task: task.id }), (c) => taskPage(db, c, task), 'rules')),
    p('contestants.html', tx(db, 'contestantsTitle'), tx(db, 'contestantsDesc'), (c) => contestants(db, c), 'contestants'),
    ...db.contestants.map((x) => p(`contestants/${x.id}.html`, who(db, x.id).full, tx(db, 'contestantDesc', { who: who(db, x.id).full }), (c) => contestantPage(db, c, x), 'contestants')),
    p('duel.html', tx(db, 'duelTitle'), tx(db, 'duelDesc'), (c) => duel(db, c), 'duel'),
    p('works.html', tx(db, 'worksTitle'), tx(db, 'worksDesc'), (c) => works(db, c), 'works'),
    p('works-compare.html', tx(db, 'compareTitle'), tx(db, 'compareDesc'), (c) => worksCompare(db, c), 'works'),
    ...db.works.map((x) => p(`works/${x.id}.html`, x.title, tx(db, 'workDesc', { task: db.by.challenges.get(x.task).name, who: who(db, x.contestant).full }), (c) => workPage(db, c, x), 'works')),
    p('404.html', tx(db, 'notFoundTitle'), '', (c) => notFound(db, c)),
  ].map((x) => ({ ...x, def }));
}

export function shell(db, ctx, page) {
  const nav = [['rules', tx(db, 'navRules'), 'rules.html'], ['boards', tx(db, 'navBoards'), `banks/${db.releases.at(-1).id}.html`], ['contestants', tx(db, 'navContestants'), 'contestants.html'], ['duel', tx(db, 'navDuel'), 'duel.html'], ['works', tx(db, 'navWorks'), 'works.html']];
  const last = db.runs.map((r) => r.date).concat(db.works.map((w) => w.date)).sort().at(-1);
  const lang = langOf(db); const other = lang === 'en' ? 'zh' : 'en';
  const switchHref = ctx.langUrl ? ctx.langUrl(other) : (lang === 'en' ? '../' : 'en/') + (page?.route === 'index.html' || !page ? '' : page.route);
  return { header: html`<header class="top"><div class="in"><a class="brand" href="${ctx.url('index.html')}">${logo}<b>${db.site.name}</b></a><nav aria-label="${tx(db, 'mainNav')}">${nav.map(([k, label, r]) => html`<a href="${ctx.url(r)}" data-nav="${k}" ${page?.nav === k ? raw('aria-current="page"') : ''}>${label}</a>`)}</nav><nav class="lang" aria-label="${tx(db, 'langNav')}"><a href="${switchHref}" hreflang="${other === 'en' ? 'en' : 'zh-CN'}" lang="${other === 'en' ? 'en' : 'zh-CN'}">${tx(db, other === 'en' ? 'langEn' : 'langZh')}</a></nav>${db.site.repo && html`<a class="star" href="${db.site.repo}" target="_blank" rel="noopener"><span aria-hidden="true">★</span>${tx(db, 'star')}</a>`}</div></header>`,
    footer: html`${db.site.repo && html`<section class="starbar"><div class="in"><div><h2>${tx(db, 'starTitle')}</h2><p>${tx(db, 'starLead')}</p></div><a class="btn light" href="${db.site.repo}" target="_blank" rel="noopener">${tx(db, 'starCta')}</a></div></section>`}<footer><div class="in"><p><b>${db.site.name}</b>${db.site.tagline}${lang === 'en' ? '. ' : '。'}${tx(db, 'footerUpdated', { date: date(last) })}</p><nav aria-label="${tx(db, 'footerNav')}"><a href="${ctx.url('rules.html')}">${tx(db, 'footerRules')}</a>${db.site.repo && html`<a href="${db.site.repo}">${tx(db, 'footerSource')}</a>`}</nav></div></footer>` };
}
