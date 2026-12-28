// 所有名次都从 data/runs 现算，数据里不存总分。
// 等级跟着大版本走：同一道题在不同大版本里可以是不同等级。
export const tierOf = (db, releaseId, taskId) => db.by.releases.get(releaseId).tiers.get(taskId);
export const pointsFor = (tier, rounds) => { const i = rounds.indexOf('pass'); return i < 0 ? 0 : tier.points[i]; };
export const maxPoints = (db, releaseId) => { const r = db.by.releases.get(releaseId); return sum(r.tasks.map((t) => r.worth.get(t))); };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => sum(a) / a.length;
const sumOrNull = (a) => (a.length && a.every((x) => x != null) ? sum(a) : null);

// 一场成绩能不能算进某个大版本。优先本版本自己的场次：同一位选手、同一道题只要本版考过，就不带别版的进来；本版没考过的题，才沿用上一版同题同小版本的成绩，避免一套题算两遍再平均。
const fits = (order, release, home, run) => release.id === home.id || (order(release) >= order(home) && !release.archive && !home.archive && (release.network === 'open' || run.network === 'cut' || run.audit?.web === 'none'));

// 一个大版本的全部有效场次。题的小版本和清单一致才算；只有几道题对得上，就只取那几道，用时和费用也按题重新加。
export function runsOf(db, releaseId) {
  const release = db.by.releases.get(releaseId); const out = [];
  const order = (r) => db.releases.indexOf(r);
  // 不在名单里、本版一场也没考的选手不带进来：沿用的旧成绩凑不成一次参赛，只会在榜下留半行。
  const inIt = new Set([...(release.roster ?? []), ...db.runs.filter((r) => r.release === releaseId && r.status === 'valid').map((r) => r.contestant)]);
  for (const run of db.runs) {
    if (run.status !== 'valid' || (release.roster && !inIt.has(run.contestant)) || !fits(order, release, db.by.releases.get(run.release), run)) continue;
    const results = run.results.filter((x) => release.revisions.has(x.task) && release.revisions.get(x.task) === (x.revision ?? null));
    if (!results.length) continue;
    out.push(results.length === run.results.length ? run : { ...run, results, seconds: sumOrNull(results.map((x) => x.seconds)), cost: run.cost.basis === 'metered' ? { ...run.cost, usd: sumOrNull(results.map((x) => x.costUsd)) } : run.cost });
  }
  return out;
}

export function attempts(db, { release, contestant, task }) {
  const all = runsOf(db, release).filter((r) => !contestant || r.contestant === contestant);
  const own = new Set(all.filter((r) => r.release === release).flatMap((r) => r.results.map((x) => `${r.contestant}\0${x.task}`)));
  const out = [];
  for (const run of all) {
    for (const x of run.results) {
      if (task && x.task !== task) continue;
      // 这位选手本版已经考过的题，不再沿用别版的同一题，避免一套题算两遍。别人重考不影响沿用。
      if (run.release !== release && own.has(`${run.contestant}\0${x.task}`)) continue;
      const base = { ...x, run, contestant: run.contestant };
      // 数场次的题型直接写考了几场、过了几场，过一场得 1 分。
      const tier = tierOf(db, release, x.task); if (!tier || !x.rounds) { out.push({ ...base, points: x.passed, max: x.sat, pass: x.passed === x.sat }); continue; }
      const pass = x.rounds.includes('pass');
      out.push({ ...base, tier, points: pointsFor(tier, x.rounds), max: Math.max(...tier.points), pass, sat: 1, passed: pass ? 1 : 0 });
    }
  }
  return out;
}

export function summary(db, releaseId, contestantId) {
  const release = db.by.releases.get(releaseId);
  const list = attempts(db, { release: releaseId, contestant: contestantId });
  const runs = runsOf(db, releaseId).filter((r) => r.contestant === contestantId);
  const perTask = new Map();
  for (const t of release.tasks) { const a = list.filter((x) => x.task === t); if (a.length) perTask.set(t, { attempts: a, points: mean(a.map((x) => x.points)), max: Math.max(...a.map((x) => x.max)) }); }
  const covered = [...perTask.keys()]; const left = release.tasks.filter((t) => (perTask.get(t)?.max ?? 0) < release.worth.get(t));
  return {
    release, contestant: contestantId, runs, attempts: list, perTask, covered,
    left, full: !left.length,
    points: sum([...perTask.values()].map((x) => x.points)),
    max: sum([...perTask.values()].map((x) => x.max)),
    earned: sum(list.map((x) => x.points)),
    seconds: sumOrNull(runs.map((r) => r.seconds)),
    // 按题取一套：本版考过的用本版，没考过的用上一版。场次总价不直接相加，避免同一题算两次。
    cost: sumOrNull([...perTask.values()].map((x) => {
      const vals = x.attempts.map((a) => a.costUsd ?? null);
      return vals.every((v) => v != null) ? mean(vals) : null;
    })),
    subscription: runs.some((r) => r.cost.basis === 'subscription'),
  };
}

// 考一遍的总用时和总费用：把考过的题加起来。同一题考过几场就取平均，算不出来返回 null。
export function totals(s) {
  const tasks = [...s.perTask.values()].map((x) => x.attempts); const n = tasks[0]?.length ?? 0; const even = tasks.every((a) => a.length === n);
  const per = (k) => sumOrNull(tasks.map((a) => (a.every((x) => x[k] != null) ? mean(a.map((x) => x[k])) : null)));
  return { seconds: even && s.seconds != null ? s.seconds / n : per('seconds'), cost: even && s.cost != null ? s.cost / n : per('costUsd'), sittings: even ? n : null };
}

// 还在考的大版本考到哪了：名单里谁考完了、谁还差哪几题，成绩截至哪天。考完的大版本返回 null。
export function progress(db, releaseId) {
  const release = db.by.releases.get(releaseId); if (release.status !== 'running') return null;
  const going = (release.roster ?? []).map((id) => { const s = summary(db, releaseId, id); return { id, covered: s.covered.length, left: s.left }; });
  return { asOf: runsOf(db, releaseId).map((r) => r.date).sort().at(-1) ?? null, done: going.filter((x) => !x.left.length), going: going.filter((x) => x.left.length) };
}
export const stillIn = (db, releaseId, id) => progress(db, releaseId)?.going.find((x) => x.id === id) ?? null;

// 新指标加在这里：输入 summary，返回数字；算不出来就返回 null。
export const metrics = {
  points: (s) => s.points,
  firstPassRate: (s) => (s.attempts.length ? s.attempts.filter((x) => x.rounds?.[0] === 'pass').length / s.attempts.length : null),
  secondsPerPoint: (s) => (s.seconds != null && s.earned > 0 ? s.seconds / s.earned : null),
  costPerPoint: (s) => (s.cost != null && s.earned > 0 ? s.cost / s.earned : null),
};

export function rank(db, releaseId, board) {
  const ids = [...new Set(runsOf(db, releaseId).map((r) => r.contestant))];
  const all = ids.map((id) => { const s = summary(db, releaseId, id); return { id, s, value: metrics[board.metric](s) }; });
  const dir = board.order === 'asc' ? 1 : -1;
  const ok = (x) => x.value != null && (board.coverage === 'any' || x.s.full);
  const ranked = all.filter(ok).sort((a, b) => dir * (a.value - b.value) || a.id.localeCompare(b.id));
  ranked.forEach((x, i) => { x.rank = i && Math.abs(ranked[i - 1].value - x.value) < 1e-9 ? ranked[i - 1].rank : i + 1; });
  const rest = all.filter((x) => !ok(x)).sort((a, b) => b.s.covered.length - a.s.covered.length || b.s.points / b.s.max - a.s.points / a.s.max);
  return { ranked, rest };
}

// 单题最好纪录：只看通关的场次。metric 是 seconds 或 costUsd。
export function record(db, releaseId, taskId, metric) {
  return attempts(db, { release: releaseId, task: taskId }).filter((x) => x.pass && x[metric] != null).sort((a, b) => a[metric] - b[metric])[0] ?? null;
}

export function taskTable(db, releaseId, taskId) {
  const by = new Map();
  for (const x of attempts(db, { release: releaseId, task: taskId })) (by.get(x.contestant) ?? by.set(x.contestant, []).get(x.contestant)).push(x);
  return [...by].map(([id, a]) => ({ id, attempts: a, points: mean(a.map((x) => x.points)), seconds: a.every((x) => x.seconds != null) ? mean(a.map((x) => x.seconds)) : null, cost: a.every((x) => x.costUsd != null) ? mean(a.map((x) => x.costUsd)) : null }))
    .sort((a, b) => b.points - a.points || (a.seconds ?? 1e9) - (b.seconds ?? 1e9));
}

// 一共考了几场、过了几场。
export const tally = (list) => ({ n: sum(list.map((x) => x.sat)), pass: sum(list.map((x) => x.passed)) });
export const passRate = (list) => { const { n, pass } = tally(list); return n ? pass / n : null; };
