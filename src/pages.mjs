import { hero, logo } from './art.mjs';
import { costText, coverage, date, duration, idCard, lamps, legend, matrix, num, radar, reading, revision, stageTag, tierTag, usd, who, whoLink, workCard, workTask } from './components.mjs';
import { ability } from './lib/ability.mjs';
import { html, json, range, raw } from './lib/html.mjs';
import { attempts, maxPoints, metrics, passRate, progress, rank, record, runsOf, stillIn, summary, taskTable, tierOf, totals } from './lib/score.mjs';

const pct = (v) => `${Math.round(v * 100)}%`;
const METRIC_FMT = { points: (v) => num(v), firstPassRate: pct, secondsPerPoint: duration, costPerPoint: usd, seconds: duration, costUsd: usd };
// 按每得 1 分折算的榜，旁边再写整套题一共用了多少。
const PER_POINT = { secondsPerPoint: (t) => duration(t.seconds), costPerPoint: (t) => usd(t.cost) };
const head = (title, lead, extra) => html`<header class="page-head"><h1>${title}</h1>${lead && html`<p class="lead">${lead}</p>`}${extra}</header>`;
const crumbs = (ctx, items) => html`<nav class="crumbs" aria-label="位置">${items.map(([t, r]) => (r ? html`<a href="${ctx.url(r)}">${t}</a>` : html`<span>${t}</span>`))}</nav>`;
const boardRoute = (bank, board) => `banks/${bank}-${board}.html`;
const perRound = (db, releaseId, t) => tierOf(db, releaseId, t).points;
const count = (n) => (n <= 10 ? '零一二三四五六七八九十'[n] : String(n));
const names = (tiers) => tiers.map((t) => t.name).join('、');
const people = (db, bank) => {
  const played = rank(db, bank.id, db.by.boards.get(db.site.defaultBoard)); const ids = [...played.ranked, ...played.rest].map((x) => x.id);
  return [...ids, ...(bank.roster ?? []).filter((x) => !ids.includes(x))];
};
const hardest = (db, bank) => bank.tasks.map((t) => { const a = attempts(db, { release: bank.id, task: t }); return { t, n: a.length, pass: a.filter((x) => x.pass).length }; }).filter((x) => x.n > 2).sort((a, b) => a.pass / a.n - b.pass / b.n)[0];
const finding = (db, bank) => { const h = hardest(db, bank); return h ? `${h.t} 考了 ${h.n} 场，${h.pass ? `只过了 ${h.pass} 场` : '还没人过'}` : `${bank.name}：成绩待公布`; };

// 还在考的大版本，在成绩上面写一行考到哪了。
const missing = (x) => (x.left.length > 3 ? `还差 ${x.left.length} 题` : `还差 ${x.left.join('、')}`);
function live(db, bank) {
  const p = progress(db, bank.id); if (!p?.asOf) return '';
  return html`<p class="live"><b>还在考</b><span>成绩截至 ${date(p.asOf)}。${p.done.length ? `${p.done.length} 位考完了` : '还没人考完'}${p.going.map((x) => `，${who(db, x.id).model.name} ${missing(x)}`)}。</span></p>`;
}

function rankRows(db, ctx, bankId, board, limit) {
  const { ranked } = rank(db, bankId, board); const fmt = METRIC_FMT[board.metric];
  const top = Math.max(...ranked.map((x) => x.value)); const full = board.metric === 'points' ? maxPoints(db, bankId) : board.metric === 'firstPassRate' ? 1 : top;
  return html`<ol class="ranks">${ranked.slice(0, limit).map((x) => html`<li class="${x.rank === 1 ? 'first' : ''}"><span class="no">${x.rank}</span>${whoLink(db, ctx, x.id)}<span class="bar"><i style="width:${Math.max(2, (x.value / full) * 100).toFixed(1)}%"></i></span><span class="val"><b>${fmt(x.value)}</b>${PER_POINT[board.metric] && html`<small>每得 1 分</small>`}<small>${`${board.metric === 'points' ? `满分 ${full}，` : ''}${coverage(x.s)}${PER_POINT[board.metric] ? `，共 ${PER_POINT[board.metric](totals(x.s))}` : ''}`.replaceAll(' ', '\u00a0')}</small></span></li>`)}</ol>`;
}

function home(db, ctx) {
  const bank = db.by.releases.get(db.site.defaultRelease); const running = db.releases.filter((b) => b.status !== 'scored' && b.id !== bank.id).reverse(); const h = hardest(db, bank);
  return html`<section class="hero"><div class="in"><div><h1>谁能修好祖传代码？</h1><p>一万多行的老系统，处处是前人留下的惊喜。把 AI 编程选手关进去修 bug，看谁修得好、修得快、修得省。</p>
<p class="actions"><a class="btn light" href="${ctx.url(boardRoute(bank.id, db.site.defaultBoard))}">看排行榜</a><a class="btn ghost" href="${ctx.url('rules.html')}">怎么考的</a></p></div></div>${hero()}</section>
<section class="box"><div class="in"><div class="split"><h2>${finding(db, bank)}</h2>${legend}</div>${live(db, bank)}${matrix(db, ctx, bank, people(db, bank))}<p class="more"><a href="${ctx.url(`banks/${bank.id}.html`)}">${bank.name} 全部成绩</a>${h && html`<a href="${ctx.url(`tasks/${h.t}.html`)}">${h.t} 谁考过</a>`}</p></div></section>
<section class="band"><div class="in"><h2>总分、稳定、速度、花费</h2><p class="lead">${bank.name}，只排考满全部 ${bank.tasks.length} 题的选手，${progress(db, bank.id)?.going.length ? '还在考的先不排' : '没考全的不算'}。</p><div class="quad">${db.boards.map((b) => html`<div class="mini"><h3><a href="${ctx.url(boardRoute(bank.id, b.id))}">${b.title}</a></h3>${rankRows(db, ctx, bank.id, b, 3)}</div>`)}</div></div></section>
${running.map((b) => html`<section class="box"><div class="in"><div class="split"><h2>${b.name} 正在考</h2>${legend}</div><p class="lead">${b.summary}${finding(db, b)}。</p>${live(db, b)}${matrix(db, ctx, b, people(db, b))}<p class="more"><a href="${ctx.url(`banks/${b.id}.html`)}">${b.name} 全部成绩</a></p></div></section>`)}
<section class="band"><div class="in"><h2>番外：让模型画游戏、拍短片</h2><p class="lead">不打分，只看审美、执行力和完成度。所有画面都是模型自己写代码画的。</p><div class="works">${db.works.slice().sort(byDateDesc).slice(0, 8).map((w) => workCard(db, ctx, w))}</div><p class="more"><a href="${ctx.url('works.html')}">全部 ${db.works.length} 件作品</a><a href="${ctx.url('works-compare.html')}">并排对比</a></p></div></section>`;
}
// 正式考的排在预演前面，再按日期从新到旧。
const byDateDesc = (a, b) => (a.stage === 'rehearsal') - (b.stage === 'rehearsal') || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

function rules(db, ctx) {
  const bank = db.by.releases.get(db.site.defaultRelease);
  const steps = [['读题', '发一整套老代码，外加一张报修单。单子只管诉苦：哪儿不对劲写得清清楚楚，为什么不对劲，一个字没有。'], ['写方案', '先通读代码，写下打算怎么改。这一步只许动脑，不许动代码。'], ['动手改', '换一个全新的会话，之前聊过什么全忘了，手里只剩那份方案。测试？没有，一条都不给。'], ['判分', '先看报修的毛病治好没有，再把全部回归测试跑一遍，看有没有治好了头、弄坏了脚。'], ['再来一轮', '没过就再来，机会用完为止。考官是台复读机，只会说固定的几句，对谁都一样，错在哪绝不透露。']];
  return html`${head('题库怎么考', '同一套老系统，同一套规矩，不同的只有选手。比赛图个乐，判分不放水。', html`<ul class="jump"><li><a href="#tiers">等级</a></li><li><a href="#ranking">排名</a></li><li><a href="#fair">考场纪律</a></li><li><a href="#power">能力值</a></li><li><a href="#versions">版本</a></li></ul>`)}
<section class="band flush"><div class="in"><h2>一道题的五步</h2><ol class="steps">${steps.map(([t, d]) => html`<li><b>${t}</b><p>${d}</p></li>`)}</ol></div></section>
<section class="box"><div class="in"><h2>一轮一盏灯</h2><p class="lead">规则借自花剑裁判器：刺中有效部位亮彩灯，刺中无效部位亮白灯。</p><div class="lampdemo">
<div>${lamps(['pass'], [1])}<b>绿灯，修好了</b><p>报修的问题解决了，回归测试也全过。灯里的数字是这题得几分，可以下班。</p></div><div>${lamps(['regression'], [1])}<b>白灯，不得分</b><p>问题解决了，却碰坏了别的功能。修一个，送一个。</p></div><div>${lamps(['fail'], [1])}<b>不亮，没修好</b><p>报修的问题还在，跟没来过一样。</p></div></div></div></section>
<section class="band" id="tiers"><div class="in"><h2>${count(bank.levels.length)}个等级</h2><p class="lead">越难的题给的机会越多，越早修好分越高。${otherLevels(db, bank)}</p><div class="tiers">${bank.levels.map((t) => {
    const a = attempts(db, { release: bank.id }).filter((x) => x.tier.id === t.id); const r = passRate(a);
    return html`<article style="--t:${t.color}"><h3>${t.name}</h3><p>${t.blurb}</p><dl><div><dt>机会</dt><dd>${t.points.length} 轮</dd></div><div><dt>得分</dt><dd>${t.points.map((p, i) => html`<span>第 ${i + 1} 轮 ${p} 分</span>`)}</dd></div><div><dt>藏了几处问题</dt><dd>${range(t.defects)} 处</dd></div><div><dt>${bank.id} 通过率</dt><dd>${r == null ? '还没人考' : html`${pct(r)}<small>${a.length} 场里过了 ${a.filter((x) => x.pass).length} 场</small>`}</dd></div></dl></article>`;
  })}</div></div></section>
<section class="band tint" id="ranking"><div class="in cols"><div><h2>怎么排名</h2><p>每个大版本单独排，不同大版本的总分不能放在一起比。</p><p>只有考满全部题目的选手才有名次。只考了几道的，列在榜单下面，写明考了哪几道。</p><p>同一位选手把题考过几遍，就按每道题取平均，运气也是实力的一部分，别太当真。</p></div>
<div><h2>时间和费用</h2><p>只算选手答题的时间，判分的时间不记在选手头上。没通关的题照样计时，排名时再除以得到的分数，想靠早早交卷混个第一，没门。</p><p>费用按 token 用量和模型价格表折算，不是账单。在订阅里跑的场次没有按量计费，可那不叫免费，所以不参加费用排名。</p><p>单题纪录只收通关的场次。</p></div></div></section>
<section class="band" id="fair"><div class="in cols"><div><h2>考场纪律</h2><ul class="plain"><li>选手关在隔离的账户里答题，只看得到自己那道题，抄不到隔壁的。</li><li>写方案和动手改是两个全新会话，上一步的记忆不许带进场。</li><li>赛后逐条翻命令记录，一次越界偷看都没有，才算正式成绩。</li><li>额度用完、网络断线没考成的，不算零分，补考就是。</li></ul></div>
<div><h2>题目去哪了</h2><p>锁柜子里了。题面、代码和答案一公开，下一代模型就会把它们当课文背下来，这比赛也就没得看了。所以这里只讲怎么考、有多难、谁得了几分。</p><p>赛制受「屎山论剑」启发，题目和系统代码是重新写的。</p></div></div></section>
${powerRules(db)}
<section class="band" id="versions"><div class="in"><h2>题库版本</h2><p class="lead">大版本是一张菜单，小版本跟着每道菜走。</p>
<div class="cols version-intro"><p>v2.5 这样的大版本，写的是这回考哪几道题、每道用第几版。题目自己数版本：题面、给的材料或判分真改了，才从第 1 版升到第 2 版，改个错别字不算。</p>
<p>这样换菜单不用整桌重做。没动过的题，老成绩直接端进下一个大版本；动过的那道重考就行，别的题不受牵连。</p></div><div class="versions">${[...db.releases].reverse().map((b) => html`<a href="${ctx.url(`banks/${b.id}.html`)}"><b>${b.id}</b><span>${b.summary}</span><small>${menu(db, b)}</small><small>满分 ${maxPoints(db, b.id)} 分，${b.status === 'scored' ? '已出成绩' : progress(db, b.id)?.asOf ? '还在考，已出部分成绩' : '正在考'}</small></a>`)}</div></div></section>`;
}

// 别的大版本等级分得不一样，就补一句；一样的不写。
function otherLevels(db, bank) {
  const key = (b) => names(b.levels); const rest = [...db.releases].reverse().filter((b) => key(b) !== key(bank));
  return [...new Set(rest.map(key))].map((k) => { const same = rest.filter((b) => key(b) === k); return `${same.map((b) => b.id).join('、')} 分${count(same[0].levels.length)}个等级：${k}。`; }).join('');
}

// 一个大版本的清单，写成一句话。
const itemName = (db, id) => db.by.challenges.get(id)?.name ?? id;
function menu(db, b) {
  if (b.archive) return `${b.tasks.length} 道代码题。那时候题目还没有自己的版本号，所以单独存档，成绩不往后带。`;
  const visual = b.visuals.length ? `，加 ${b.visuals.length} 道不打分的视觉题：${b.visuals.map((x) => itemName(db, x.id)).join('和')}` : '';
  const newer = [...new Set(b.list.map((x) => x.revision))].filter((n) => n > 1).sort().map((n) => `${b.list.filter((x) => x.revision === n).map((x) => itemName(db, x.id)).join('、')}用${revision(n)}`);
  return `${b.tasks.length} 道代码题${visual}。${newer.length ? `${newer.join('，')}，其余都是第 1 版` : '每道题都是第 1 版'}。`;
}
const tick = ({ metric }, v) => reading({ raw: v, metric });
const credit = (db) => { const { source } = db.abilities; const v = db.abilityValues; const days = [...new Set(Object.values(v.metrics).map((m) => m.published))].sort(); return html`数据来自 ${source.name} 的公开数据集 <a href="${source.datasetUrl}">${source.dataset}</a>，按 <a href="${source.licenseUrl}">${source.license}</a> 使用，0 到 100 的分是我们换算的。${source.name} 发布于 ${days.map(date).join('、')}，我们读取于 ${date(v.fetched)}。`; };
function powerRules(db) {
  const { name, items, source, match } = db.abilities;
  return html`<section class="band tint" id="power"><div class="in"><h2>能力值怎么来的</h2><p class="lead">选手卡上的能力值是赛前体检，不是考试成绩，也不进任何排行榜。</p>
<div class="cols power-intro"><p>体检是 <a href="${source.url}">${source.name}</a> 做的：真实用户拿这些模型干活，它记下活办成没有、被纠正了几回、花了多少钱。我们挑出五项，换算成 0 到 100 分，再按占比合成一个${name}。</p>
<p>型号和思考强度都对得上才填，对不上就写“暂无”，不拿同门师兄弟的数来顶。现在 ${db.contestants.length} 位选手里对上了 ${Object.keys(match).length} 位。它量的是模型，不管用什么兵器。</p></div>
<ul class="power-table">${items.map((x) => html`<li><b>${x.name}</b><span>${x.about}<small>${x.metric.label}</small></span><span><small>占${name}</small>${x.weight}%</span><span><small>0 分到 100 分</small>${tick(x, x.scale.zero)} → ${tick(x, x.scale.full)}</span><span><small>对应我们考的</small>${x.exam}</span></li>`)}</ul>
<p class="note">刻度两头是定死的，来了新选手，老选手的分不会变，${source.name} 更新了读数才会变。五项里缺一项，就不算${name}。费用和字数按倍数算：每省一半，加的分一样多。</p><p class="note">${credit(db)}</p></div></section>`;
}

const bankTabs = (db, ctx, bank, board) => html`<nav class="tabs" aria-label="题库版本">${[...db.releases].reverse().map((b) => html`<a href="${ctx.url(board ? boardRoute(b.id, board.id) : `banks/${b.id}.html`)}" ${b.id === bank.id ? raw('aria-current="page"') : ''}>${b.id}</a>`)}</nav>`;
const boardTabs = (db, ctx, bank, board) => html`<nav class="tabs boards" aria-label="榜单"><a href="${ctx.url(`banks/${bank.id}.html`)}" ${board ? '' : raw('aria-current="page"')}>灯板</a>${db.boards.map((b) => html`<a href="${ctx.url(boardRoute(bank.id, b.id))}" ${board?.id === b.id ? raw('aria-current="page"') : ''}>${b.name}</a>`)}</nav>`;

function bankPage(db, ctx, bank) {
  const all = attempts(db, { release: bank.id }); const runs = runsOf(db, bank.id).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return html`${head(bank.name, bank.summary, html`<div class="tabrow">${bankTabs(db, ctx, bank)}${boardTabs(db, ctx, bank)}</div>`)}
<section class="box"><div class="in"><div class="split"><h2>${finding(db, bank)}</h2>${legend}</div>${live(db, bank)}${matrix(db, ctx, bank, people(db, bank))}</div></section>
<section class="band"><div class="in"><h2>题目</h2><p class="lead">${menu(db, bank)}<a href="${ctx.url('rules.html', null, 'versions')}">版本怎么数</a></p><div class="gradient">${bank.levels.map((t) => {
    const a = all.filter((x) => x.tier.id === t.id); const r = passRate(a);
    return html`<div class="grow"><span>${tierTag(t)}</span><span class="tasks">${bank.tasks.filter((x) => tierOf(db, bank.id, x).id === t.id).map((x) => html`<a href="${ctx.url(`tasks/${x}.html`)}">${x}</a>`)}</span><span class="bar"><i style="width:${r == null ? 0 : Math.max(1, r * 100)}%;background:${t.color}"></i></span><span class="val">${r == null ? html`<small>等成绩</small>` : html`<b>${pct(r)}</b><small>${a.length} 场过了 ${a.filter((x) => x.pass).length} 场</small>`}</span></div>`;
  })}${bank.visuals.length ? html`<div class="grow visual"><span><span class="tier" style="--t:var(--ink)">视觉</span></span><span class="tasks">${bank.visuals.map((x) => html`<a href="${ctx.url('works.html', { rev: `${x.id}@${x.revision}` })}">${itemName(db, x.id)}</a>`)}</span><span class="val"><small>不打分</small></span></div>` : ''}</div>${bank.notes.map((n) => html`<p class="note">${n}</p>`)}
<p class="note">系统代码 ${bank.codebase.lines.toLocaleString('en-US')} 行，${bank.codebase.files} 个文件，${bank.codebase.regressionTests} 条回归测试守着。${date(bank.opened)}开考。</p></div></section>
${runs.length ? html`<section class="band tint"><div class="in"><h2>每一场</h2>${runTable(db, ctx, runs, { home: bank.id })}</div></section>` : html`<section class="band tint"><div class="in"><h2>参赛名单</h2><div class="cards six">${(bank.roster ?? []).map((id) => idCard(db, ctx, id))}</div></div></section>`}`;
}

function runTable(db, ctx, runs, { solo, home } = {}) {
  return html`<ul class="runs">${runs.map((r) => html`<li id="${r.id}" class="${r.status}">${solo ? html`<b class="run-bank"><a href="${ctx.url(`banks/${r.release}.html`)}">${r.release}</a></b>` : whoLink(db, ctx, r.contestant)}<span class="run-tasks">${r.results.map((x) => html`<a href="${ctx.url(`tasks/${x.task}.html`)}">${x.task}${lamps(x.rounds, perRound(db, home ?? r.release, x.task))}</a>`)}</span>
<span class="run-meta"><span>${date(r.date)}</span>${home && r.release !== home && html`<span>沿用 ${r.release} 的成绩</span>`}${r.status === 'valid' && html`<span>用时 ${duration(r.seconds)}</span><span>${costText(r)}</span>`}</span>${r.note && html`<p>${r.note}</p>`}</li>`)}</ul>`;
}

function boardPage(db, ctx, bank, board) {
  const { ranked, rest } = rank(db, bank.id, board); const fmt = METRIC_FMT[board.metric];
  const going = progress(db, bank.id)?.going ?? []; const still = (x) => going.find((y) => y.id === x.id);
  const why = (x) => (still(x) ? `考了 ${x.s.covered.length}/${bank.tasks.length} 题，${missing(still(x))}` : !x.s.full ? `考了 ${x.s.covered.join('、')}` : x.s.subscription ? '订阅内，不按量计费' : '记录不全');
  const partial = (x) => (x.value == null ? (x.s.subscription && board.metric === 'costPerPoint' ? '不计费' : '没得分，算不出') : board.metric === 'points' ? `${num(x.value)}/${x.s.max} 分` : !PER_POINT[board.metric] ? fmt(x.value) : `每得 1 分 ${fmt(x.value)}`);
  return html`${head(board.title, board.explain, html`<div class="tabrow">${bankTabs(db, ctx, bank, board)}${boardTabs(db, ctx, bank, board)}</div>`)}
<section class="band flush"><div class="in">${live(db, bank)}${ranked.length ? rankRows(db, ctx, bank.id, board) : html`<div class="empty"><h2>成绩待公布</h2><p>${bank.name} 正在考，成绩出来就会排在这里。</p><div class="cards six">${(bank.roster ?? []).map((id) => idCard(db, ctx, id))}</div></div>`}</div></section>
${board.records && ranked.length ? html`<section class="box"><div class="in"><h2>${board.records.title}</h2><ul class="records">${bank.tasks.map((t) => {
    const x = record(db, bank.id, t, board.records.metric); const n = attempts(db, { release: bank.id, task: t }).filter((y) => y.pass).length;
    return html`<li><a href="${ctx.url(`tasks/${t}.html`)}">${t}</a>${tierTag(tierOf(db, bank.id, t))}<b>${x ? METRIC_FMT[board.records.metric](x[board.records.metric]) : '还没有'}</b>${x ? whoLink(db, ctx, x.contestant) : ''}<small>${n} 场通关</small></li>`;
  })}</ul></div></section>` : ''}
${rest.length ? html`<section class="band"><div class="in"><h2>${going.length ? '还在考，先不排名' : '没考全，不排名'}</h2><p class="lead">${going.length ? '剩下的题考完就上榜。' : ''}想比两位选手，去<a href="${ctx.url('duel.html')}">对阵</a>。</p><ul class="partial">${rest.map((x) => html`<li>${whoLink(db, ctx, x.id)}<span>${why(x)}</span><b>${partial(x)}</b></li>`)}</ul></div></section>` : ''}`;
}

// 考过这道题的大版本，有成绩的在前，新的在前。题目页的等级按第一个写。
const banksOf = (db, task) => { const sat = (b) => attempts(db, { release: b.id, task: task.id }).length > 0; return db.releases.filter((b) => b.tasks.includes(task.id)).reverse().sort((a, b) => sat(b) - sat(a)); };

function taskPage(db, ctx, task) {
  const banks = banksOf(db, task); const tier = tierOf(db, banks[0].id, task.id); const all = attempts(db, { release: banks[0].id, task: task.id }); const r = passRate(all);
  const sib = db.tasks.filter((t) => tierOf(db, banks[0].id, t.id)?.id === tier.id && t.id !== task.id);
  const differs = (b) => { const t = tierOf(db, b.id, task.id); return t.id === tier.id && String(t.points) === String(tier.points) ? '' : `在这个大版本里是${t.name}题，${t.points.length} 次机会，最多得 ${Math.max(...t.points)} 分。`; };
  return html`${crumbs(ctx, [['题库', 'rules.html'], ...banks.slice(0, 1).map((b) => [b.name, `banks/${b.id}.html`]), [task.id]])}
${head(task.id, `${tier.name}题，${tier.points.length} 次机会，${tier.points.map((p, i) => `第 ${i + 1} 轮修好得 ${p} 分`).join('，')}。`, html`<div class="facts"><div><b>${all.length}</b><span>场考试${all.length ? `（${banks[0].id}）` : ''}</span></div><div><b>${r == null ? '–' : pct(r)}</b><span>通过率</span></div><div><b>${all.filter((x) => x.rounds[0] === 'pass').length}</b><span>场一轮就过</span></div><div><b>${all.reduce((a, x) => a + x.rounds.filter((o) => o === 'regression').length, 0)}</b><span>次白灯</span></div></div>`)}
${banks.map((b) => { const rows = taskTable(db, b.id, task.id); return html`<section class="band ${rows.length ? '' : 'tint'}"><div class="in"><h2><a href="${ctx.url(`banks/${b.id}.html`)}">${b.name}</a></h2>${!b.archive && html`<p class="lead">用的是 ${task.id} ${revision(b.revisions.get(task.id))}。${differs(b)}</p>`}${b.archive && differs(b) && html`<p class="lead">${differs(b)}</p>`}${rows.length ? html`<div class="box inset"><ul class="taskrows">${rows.map((x) => html`<li>${whoLink(db, ctx, x.id)}<span class="att">${x.attempts.map((a) => lamps(a.rounds, perRound(db, b.id, task.id)))}</span><span><b>${num(x.points)}</b><small>/${perRound(db, b.id, task.id)[0]} 分</small></span><span><small>用时</small>${duration(x.seconds)}</span><span><small>费用</small>${x.attempts.every((a) => a.run.cost.basis === 'subscription') ? '订阅内' : usd(x.cost)}</span></li>`)}</ul></div>` : html`<p class="lead">成绩待公布。</p>`}</div></section>`; })}
<section class="band"><div class="in"><h2>题面锁着呢</h2><p class="lead">一公开就会被背下来。<a href="${ctx.url('rules.html')}">怎么考、有多难，看这里</a>。同是${tier.name}题的还有${sib.map((t, i) => html`${i ? '、' : ' '}<a href="${ctx.url(`tasks/${t.id}.html`)}">${t.id}</a>`)}。</p></div></section>`;
}

const filters = (db, groups, target, total, unit) => html`<form class="filters" data-filter="${target}"><label class="search"><span>搜索</span><input id="q-${target}" name="text" type="search" autocomplete="off" placeholder="模型、harness"></label>${groups.map(([key, name, opts]) => opts.length > 1 && html`<fieldset><legend>${name}</legend><label class="chip"><input type="radio" name="${key}" value="" checked><span>全部</span></label>${opts.map(([v, t]) => html`<label class="chip"><input type="radio" name="${key}" value="${v}"><span>${t}</span></label>`)}</fieldset>`)}<p class="count" aria-live="polite"><b data-count>${total}</b> ${unit}</p></form>`;
const used = (db, table, ids) => db[table].filter((x) => ids.includes(x.id)).map((x) => [x.id, x.name ?? x.id]);

function contestants(db, ctx) {
  const cs = db.contestants;
  const weight = (id) => Math.max(0, ...db.releases.map((b) => { const s = summary(db, b.id, id); return s.covered.length ? s.covered.length / b.tasks.length + s.points / s.max / 10 : 0; }));
  const list = cs.map((c) => c.id).sort((a, b) => weight(b) - weight(a));
  return html`${head('选手', html`一位选手 = 兵器 + 模型 + 思考强度。换掉其中一样，就是另一位选手。卡片上的${db.abilities.name}来自 ${db.abilities.source.name}，不是考试成绩，<a href="${ctx.url('rules.html', null, 'power')}">来历在这里</a>。`, filters(db, [['harness', '兵器', used(db, 'harnesses', cs.map((c) => c.harness))], ['vendor', '厂商', used(db, 'vendors', cs.map((c) => db.by.models.get(c.model).vendor))], ['effort', '思考强度', used(db, 'efforts', cs.map((c) => c.effort))]], 'contestants', cs.length, '位选手'))}
<section class="band flush"><div class="in"><div class="cards" id="contestants">${list.map((id) => idCard(db, ctx, id))}</div><p class="empty-msg" hidden>没有符合条件的选手。</p></div></section>`;
}

function contestantPage(db, ctx, c) {
  const w = who(db, c.id); const runs = db.runs.filter((r) => r.contestant === c.id && r.status === 'valid').sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)); const works = db.works.filter((x) => x.contestant === c.id);
  const twins = db.contestants.filter((x) => x.model === c.model && x.id !== c.id);
  const waiting = db.releases.filter((b) => b.status !== 'scored' && b.roster?.includes(c.id) && !attempts(db, { release: b.id, contestant: c.id }).length);
  return html`${crumbs(ctx, [['选手', 'contestants.html'], [w.short]])}
<section class="profile"><div class="in">${idCard(db, ctx, c.id, { big: true })}<div><h1>${w.model.name}</h1><p class="lead">用 ${w.harness.name} 参赛，思考强度 ${w.effort.name}。</p>
${db.releases.slice().reverse().map((b) => { const s = summary(db, b.id, c.id); if (!s.attempts.length) return ''; return html`<div class="facts"><div><b>${num(s.points)}<small>/${s.max}</small></b><span>${b.id} 得分</span></div><div><b>${s.covered.length}<small>/${b.tasks.length}</small></b><span>考过的题</span></div><div><b>${pct(metrics.firstPassRate(s))}</b><span>一轮通过率</span></div></div><p class="ranklines">${s.full ? db.boards.map((board) => { const x = rank(db, b.id, board).ranked.find((y) => y.id === c.id); return x && html`<a href="${ctx.url(boardRoute(b.id, board.id))}">${board.name}第 ${x.rank}</a>`; }) : html`<span>${stillIn(db, b.id, c.id) ? `${b.id} 还在考，${missing(stillIn(db, b.id, c.id))}，考完再排名。` : `没考满 ${b.tasks.length} 题，不进 ${b.id} 的排名。`}</span>`}</p>`; })}
${waiting.map((b) => html`<p class="ranklines"><a href="${ctx.url(`banks/${b.id}.html`)}">正在考 ${b.name}，成绩待公布</a></p>`)}
<p class="actions">${runs.some((r) => r.status === 'valid') && html`<a class="btn" href="${ctx.url('duel.html', { a: c.id })}" data-set-a="${c.id}">找个对手</a>`}</p></div></div></section>
${powerSection(db, ctx, c.id)}
${runs.length ? html`<section class="box"><div class="in"><h2>参赛记录</h2>${runTable(db, ctx, runs, { solo: true })}</div></section>` : ''}
${works.length ? html`<section class="band"><div class="in"><h2>作品</h2><div class="works">${works.map((x) => workCard(db, ctx, x))}</div></div></section>` : ''}
${twins.length ? html`<section class="band"><div class="in"><h2>同一个模型，换了配置</h2><div class="cards">${twins.map((x) => idCard(db, ctx, x.id))}</div></div></section>` : ''}`;
}

function powerSection(db, ctx, id) {
  const a = ability(db, id); const { name, source } = db.abilities;
  if (!a.arena) return html`<section class="band tint"><div class="in"><h2>${name}暂无</h2><p class="lead">${a.reason}。对不上号就空着，不拿别人的数来凑。</p><p class="note"><a href="${ctx.url('rules.html', null, 'power')}">能力值怎么来的</a></p></div></section>`;
  return html`<section class="band tint"><div class="in"><h2>${a.total == null ? `${name}暂无` : `${name} ${Math.round(a.total)}`}</h2><p class="lead">赛前体检的结果，不是考试成绩，量的是模型，不管用什么兵器。</p><div class="powerwrap">${radar(a.items)}<ul class="power-table own">${a.items.map((x) => html`<li><b>${x.name}</b><span>${x.about}<small>${x.metric.label}</small></span><span><small>${source.name} 读数</small>${reading(x)}</span><span class="pts">${x.value == null ? '暂无' : Math.round(x.value)}</span></li>`)}</ul></div>
<p class="note">对应 ${source.name} 上的 ${a.arena}。${credit(db)}<a href="${ctx.url('rules.html', null, 'power')}">换算规则</a></p></div></section>`;
}

export function exportData(db) {
  const contestants = Object.fromEntries(db.contestants.map((c) => { const w = who(db, c.id); return [c.id, { model: w.model.name, vendor: w.model.vendor, harness: w.harness.name, effort: w.effort.name, color: w.color }]; }));
  const banks = Object.fromEntries(db.releases.map((b) => [b.id, { name: b.name, status: b.status, tasks: b.tasks, tiers: Object.fromEntries([...b.tiers].map(([t, tier]) => [t, { name: tier.name, points: tier.points }])), contestants: Object.fromEntries(db.contestants.map((c) => [c.id, summary(db, b.id, c.id)]).filter(([, s]) => s.attempts.length).map(([id, s]) => [id, Object.fromEntries([...s.perTask].map(([t, p]) => [t, { points: p.points, attempts: p.attempts.map((a) => ({ rounds: a.rounds, points: a.points, seconds: a.seconds ?? null, costUsd: a.costUsd ?? null, date: a.run.date })) }]))])) }]));
  return { contestants, banks };
}

function duel(db, ctx) {
  const data = exportData(db); const active = db.contestants.filter((c) => Object.values(data.banks).some((b) => b.contestants[c.id])); const banks = db.releases.filter((b) => Object.keys(data.banks[b.id].contestants).length).reverse(); const [a, b] = db.site.featuredDuel;
  const opts = (sel) => active.map((c) => html`<option value="${c.id}" ${c.id === sel ? raw('selected') : ''}>${who(db, c.id).full}</option>`);
  const links = Object.fromEntries([...active.map((c) => [c.id, ctx.url(`contestants/${c.id}.html`)]), ...db.tasks.map((t) => [t.id, ctx.url(`tasks/${t.id}.html`)])]);
  return html`${head('对阵', '挑两位选手，只比他们都考过的题。')}
<section class="duel" data-duel><div class="sides"><div class="red"><label for="duel-a">红方</label><select id="duel-a">${opts(a)}</select></div><div class="green"><label for="duel-b">绿方</label><select id="duel-b">${opts(b)}</select></div></div>
<div class="duel-bank" ${banks.length < 2 ? raw('hidden') : ''}><label for="duel-bank">题库</label><select id="duel-bank">${banks.map((x) => html`<option value="${x.id}">${x.name}</option>`)}</select></div>
<div class="faces">${active.map((c) => { const w = who(db, c.id); return html`<template data-face="${c.id}">${whoLink(db, ctx, c.id)}</template>`; })}</div><div data-out aria-live="polite"></div><script type="application/json">${json({ ...data, links })}</script></section>`;
}

function works(db, ctx) {
  const cs = db.works.map((w) => db.by.contestants.get(w.contestant));
  return html`${head('作品', '同样的题目，看不同模型的审美、执行力和完成度。画面全部由模型写代码画出，不打分。每道题自己数第几版，版本不同就不是同一道考题。', filters(db, [['kind', '类型', used(db, 'kinds', db.works.map((w) => db.by.challenges.get(w.task).kind))], ['rev', '题目和版本', [...new Map(db.works.map((w) => [`${w.task}@${w.revision}`, workTask(db, w)])).entries()].sort((a, b) => a[0].localeCompare(b[0]))], ['vendor', '厂商', used(db, 'vendors', cs.map((c) => db.by.models.get(c.model).vendor))], ['effort', '思考强度', used(db, 'efforts', cs.map((c) => c.effort))]], 'works', db.works.length, '件作品'))}
<section class="band flush"><div class="in"><div class="works" id="works">${db.works.slice().sort(byDateDesc).map((w) => workCard(db, ctx, w))}</div><p class="empty-msg" hidden>没有符合条件的作品。</p><p class="more"><a class="btn" href="${ctx.url('works-compare.html')}">挑两件并排看</a></p>
${db.works.some((w) => w.stage === 'rehearsal') ? html`<p class="note">标着“预演”的作品是调试考场时做的。</p>` : ''}</div></section>
<section class="band tint"><div class="in cols">${db.challenges.map((c) => html`<div><h2>${c.name}</h2><p>${c.brief}</p></div>`)}</div></section>`;
}

function player(ctx, work, ch) {
  return ch.kind === 'game'
    ? html`<div class="frame"><button class="play" type="button" data-game="${ctx.asset(`works/${work.id}/${work.game}`)}" data-title="${work.title}"><img src="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" width="900" height="1200" alt="${work.title}的标题页"><span>点一下开始玩</span></button></div>`
    : html`<div class="frame"><video controls muted loop playsinline preload="none" poster="${ctx.asset(`works/${work.id}/${work.shots[0]}.webp`)}" src="${ctx.asset(`works/${work.id}/${work.film}`)}"></video></div>`;
}

function workPage(db, ctx, work) {
  const ch = db.by.challenges.get(work.task); const w = who(db, work.contestant); const rivals = db.works.filter((x) => x.task === work.task && x.id !== work.id);
  return html`${crumbs(ctx, [['作品', 'works.html'], [work.title]])}<section class="stage"><div class="in">${player(ctx, work, ch)}<div class="about"><h1>${work.title}</h1><p class="lead">${workTask(db, work)} ${stageTag(work)}</p>${whoLink(db, ctx, work.contestant)}
${work.quote && html`<blockquote>${work.quote}<cite>模型自己写的说明</cite></blockquote>`}${work.spoiler && html`<details><summary>笑点是什么（剧透）</summary><p>${work.spoiler}</p></details>`}
<p>${ch.brief}</p>${ch.kind === 'game' ? html`<p class="note">点画面、触摸或按空格放钩。</p>` : html`<p class="note">10 秒，没有声音。</p>`}${work.stage === 'rehearsal' && html`<p class="note">这是调试考场时的预演。</p>`}
${rivals.length ? html`<p class="actions"><a class="btn" href="${ctx.url('works-compare.html', { a: work.id, b: rivals[0].id })}" data-set-a="${work.id}">和另一件并排看</a></p>` : ''}</div></div></section>
<section class="band"><div class="in"><h2>画面</h2><div class="shots">${work.shots.map((s) => html`<figure><img src="${ctx.asset(`works/${work.id}/${s}.webp`)}" width="900" height="1200" loading="lazy" alt="${ch.shots.find((x) => x.id === s).name}"><figcaption>${ch.shots.find((x) => x.id === s).name}</figcaption></figure>`)}</div></div></section>
${rivals.length ? html`<section class="band tint"><div class="in"><h2>同一道题的其他作品</h2><div class="works">${rivals.map((x) => workCard(db, ctx, x))}</div></div></section>` : ''}`;
}

function worksCompare(db, ctx) {
  const items = db.works.slice().sort(byDateDesc).map((w) => { const ch = db.by.challenges.get(w.task); const p = who(db, w.contestant); const base = ctx.asset(`works/${w.id}/`); return { id: w.id, challenge: ch.id, title: w.title, by: p.full, stage: w.stage === 'rehearsal' ? '预演' : '正式', revision: w.revision, version: workTask(db, w), url: ctx.url(`works/${w.id}.html`), shots: Object.fromEntries(w.shots.map((s) => [s, `${base}${s}.webp`])), game: w.game && base + w.game, film: w.film && base + w.film }; });
  const chs = db.challenges.filter((c) => items.some((i) => i.challenge === c.id));
  return html`${head('并排对比', '同一道题，左右各放一件。画面一起切换，短片一起播放。')}
<section class="compare" data-compare><div class="in"><nav class="tabs" data-challenges aria-label="题目">${chs.map((c, i) => html`<button type="button" data-ch="${c.id}" aria-pressed="${i === 0}">${c.name}</button>`)}</nav><div class="tabs boards" data-views aria-label="画面"></div>
<div class="pair"><div><label class="sr" for="cmp-a">左边的作品</label><select id="cmp-a"></select><div class="frame" data-slot="a"></div><p data-cap="a"></p></div><div><label class="sr" for="cmp-b">右边的作品</label><select id="cmp-b"></select><div class="frame" data-slot="b"></div><p data-cap="b"></p></div></div><p class="note" data-revs hidden></p></div>
<script type="application/json">${json({ items, challenges: chs.map((c) => ({ id: c.id, kind: c.kind, shots: c.shots })) })}</script></section>`;
}

function notFound(db, ctx) { return html`${head('没有这一页', '地址可能改过了。')}<section class="band flush"><div class="in"><p class="actions"><a class="btn" href="${ctx.url('index.html')}">回首页</a></p></div></section>`; }

export function pages(db) {
  const def = `${db.site.defaultRelease}`; const p = (route, title, description, render, nav) => ({ route, title, description, render: (ctx) => render(ctx), nav });
  return [
    p('index.html', '', db.site.description, (c) => home(db, c), 'home'),
    p('rules.html', '题库怎么考', `${count(db.by.releases.get(def).levels.length)}个等级、三种灯、每题一到三次机会：Foil Bench 的赛制、难度和排名规则。`, (c) => rules(db, c), 'rules'),
    ...db.releases.flatMap((b) => [p(`banks/${b.id}.html`, b.name, `${b.summary}${finding(db, b)}。`, (c) => bankPage(db, c, b), 'boards'), ...db.boards.map((x) => p(boardRoute(b.id, x.id), `${b.id} ${x.title}`, x.explain, (c) => boardPage(db, c, b, x), 'boards'))]),
    ...db.tasks.map((t) => p(`tasks/${t.id}.html`, `${t.id} ${tierOf(db, banksOf(db, t)[0].id, t.id).name}题`, `${t.id} 谁考过、第几轮修好、用了多久、花了多少。`, (c) => taskPage(db, c, t), 'rules')),
    p('contestants.html', '选手', '所有参赛选手的身份卡：harness、模型、思考强度和成绩。', (c) => contestants(db, c), 'contestants'),
    ...db.contestants.map((x) => p(`contestants/${x.id}.html`, who(db, x.id).full, `${who(db, x.id).full} 在 Foil Bench 的参赛记录和作品。`, (c) => contestantPage(db, c, x), 'contestants')),
    p('duel.html', '对阵', '挑两位选手，只比他们都考过的题。', (c) => duel(db, c), 'duel'),
    p('works.html', '作品', '模型写代码画的游戏和短片，可以玩、可以看、可以并排比。', (c) => works(db, c), 'works'),
    p('works-compare.html', '并排对比', '同一道题的两件作品并排看。', (c) => worksCompare(db, c), 'works'),
    ...db.works.map((x) => p(`works/${x.id}.html`, x.title, `${db.by.challenges.get(x.task).name}，${who(db, x.contestant).full}。`, (c) => workPage(db, c, x), 'works')),
    p('404.html', '没有这一页', '', (c) => notFound(db, c)),
  ].map((x) => ({ ...x, def }));
}

export function shell(db, ctx, page) {
  const nav = [['rules', '题库', 'rules.html'], ['boards', '排行榜', boardRoute(db.site.defaultRelease, db.site.defaultBoard)], ['contestants', '选手', 'contestants.html'], ['duel', '对阵', 'duel.html'], ['works', '作品', 'works.html']];
  const last = db.runs.map((r) => r.date).concat(db.works.map((w) => w.date)).sort().at(-1);
  return { header: html`<header class="top"><div class="in"><a class="brand" href="${ctx.url('index.html')}">${logo}<b>${db.site.name}</b></a><nav aria-label="主导航">${nav.map(([k, t, r]) => html`<a href="${ctx.url(r)}" data-nav="${k}" ${page?.nav === k ? raw('aria-current="page"') : ''}>${t}</a>`)}</nav>${db.site.repo && html`<a class="star" href="${db.site.repo}" target="_blank" rel="noopener"><span aria-hidden="true">★</span>标星</a>`}</div></header>`,
    footer: html`${db.site.repo && html`<section class="starbar"><div class="in"><div><h2>看得开心？点个星</h2><p>登录 GitHub，在仓库页右上角点 Star 就行。星星越多，我们出题越起劲。</p></div><a class="btn light" href="${db.site.repo}" target="_blank" rel="noopener">去 GitHub 标星</a></div></section>`}<footer><div class="in"><p><b>${db.site.name}</b>${db.site.tagline}。数据更新到 ${date(last)}。</p><nav aria-label="页脚"><a href="${ctx.url('rules.html')}">规则</a>${db.site.repo && html`<a href="${db.site.repo}">网站源码</a>`}</nav></div></footer>` };
}
