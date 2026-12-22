// 所有名次都从 data/runs 现算，数据里不存总分。
export const tierOf = (db, taskId) => db.by.tiers.get(db.by.tasks.get(taskId).tier);
export const pointsFor = (tier, rounds) => { const i = rounds.indexOf('pass'); return i < 0 ? 0 : tier.points[i]; };
export const maxPoints = (db, tasks) => tasks.reduce((a, t) => a + Math.max(...tierOf(db, t).points), 0);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => sum(a) / a.length;
const sumOrNull = (a) => (a.length && a.every((x) => x != null) ? sum(a) : null);

// 一场成绩能不能算进某个大版本：存档的老版本只认自己的；断网的版本只收断网考的，或者查过没上网的。
const fits = (release, home, run) => (release.id === home.id ? true : !release.archive && !home.archive && (release.network === 'open' || run.network === 'cut' || run.audit?.web === 'none'));

// 一个大版本的全部有效场次。题的小版本和清单一致才算；只有几道题对得上，就只取那几道，用时和费用也按题重新加。
export function runsOf(db, releaseId) {
  const release = db.by.releases.get(releaseId); const out = [];
  for (const run of db.runs) {
    if (run.status !== 'valid' || !fits(release, db.by.releases.get(run.release), run)) continue;
    const results = run.results.filter((x) => release.revisions.has(x.task) && release.revisions.get(x.task) === (x.revision ?? null));
    if (!results.length) continue;
    out.push(results.length === run.results.length ? run : { ...run, results, seconds: sumOrNull(results.map((x) => x.seconds)), cost: run.cost.basis === 'metered' ? { ...run.cost, usd: sumOrNull(results.map((x) => x.costUsd)) } : run.cost });
  }
  return out;
}

export function attempts(db, { release, contestant, task }) {
  const out = [];
  for (const run of runsOf(db, release)) {
    if (contestant && run.contestant !== contestant) continue;
    for (const x of run.results) {
      if (task && x.task !== task) continue;
      const tier = tierOf(db, x.task);
      out.push({ ...x, run, contestant: run.contestant, tier, points: pointsFor(tier, x.rounds), pass: x.rounds.includes('pass') });
    }
  }
  return out;
}

export function summary(db, releaseId, contestantId) {
  const release = db.by.releases.get(releaseId);
  const list = attempts(db, { release: releaseId, contestant: contestantId });
  const runs = runsOf(db, releaseId).filter((r) => r.contestant === contestantId);
  const perTask = new Map();
  for (const t of release.tasks) { const a = list.filter((x) => x.task === t); if (a.length) perTask.set(t, { attempts: a, points: mean(a.map((x) => x.points)) }); }
  const covered = [...perTask.keys()];
  return {
    release, contestant: contestantId, runs, attempts: list, perTask, covered,
    full: covered.length === release.tasks.length,
    points: sum([...perTask.values()].map((x) => x.points)),
    max: maxPoints(db, covered),
    earned: sum(list.map((x) => x.points)),
    seconds: sumOrNull(runs.map((r) => r.seconds)),
    cost: sumOrNull(runs.map((r) => (r.cost.basis === 'metered' ? r.cost.usd : null))),
    subscription: runs.some((r) => r.cost.basis === 'subscription'),
    costUnverified: runs.some((r) => r.cost.unverified),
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
  const going = (release.roster ?? []).map((id) => { const s = summary(db, releaseId, id); return { id, covered: s.covered.length, left: release.tasks.filter((t) => !s.perTask.has(t)) }; });
  return { asOf: runsOf(db, releaseId).map((r) => r.date).sort().at(-1) ?? null, done: going.filter((x) => !x.left.length), going: going.filter((x) => x.left.length) };
}
export const stillIn = (db, releaseId, id) => progress(db, releaseId)?.going.find((x) => x.id === id) ?? null;

// 新指标加在这里：输入 summary，返回数字；算不出来就返回 null。
export const metrics = {
  points: (s) => s.points,
  firstPassRate: (s) => (s.attempts.length ? s.attempts.filter((x) => x.rounds[0] === 'pass').length / s.attempts.length : null),
  secondsPerPoint: (s) => (s.seconds != null && s.earned > 0 ? s.seconds / s.earned : null),
  costPerPoint: (s) => (s.cost != null && s.earned > 0 ? s.cost / s.earned : null),
};

export function rank(db, releaseId, board) {
  const ids = [...new Set(runsOf(db, releaseId).map((r) => r.contestant))];
  const all = ids.map((id) => { const s = summary(db, releaseId, id); return { id, s, value: metrics[board.metric](s) }; });
  const dir = board.order === 'asc' ? 1 : -1;
  // 费用还没核对完的，先不进费用榜。
  const ok = (x) => x.value != null && (board.coverage === 'any' || x.s.full) && !(board.metric === 'costPerPoint' && x.s.costUnverified);
  const ranked = all.filter(ok).sort((a, b) => dir * (a.value - b.value) || a.id.localeCompare(b.id));
  ranked.forEach((x, i) => { x.rank = i && Math.abs(ranked[i - 1].value - x.value) < 1e-9 ? ranked[i - 1].rank : i + 1; });
  const rest = all.filter((x) => !ok(x)).sort((a, b) => b.s.covered.length - a.s.covered.length || b.s.points / b.s.max - a.s.points / a.s.max);
  return { ranked, rest };
}

// 单题最好纪录：只看通关的场次。metric 是 seconds 或 costUsd。
export function record(db, releaseId, taskId, metric) {
  return attempts(db, { release: releaseId, task: taskId }).filter((x) => x.pass && x[metric] != null && !(metric === 'costUsd' && x.run.cost.unverified)).sort((a, b) => a[metric] - b[metric])[0] ?? null;
}

export function taskTable(db, releaseId, taskId) {
  const by = new Map();
  for (const x of attempts(db, { release: releaseId, task: taskId })) (by.get(x.contestant) ?? by.set(x.contestant, []).get(x.contestant)).push(x);
  return [...by].map(([id, a]) => ({ id, attempts: a, points: mean(a.map((x) => x.points)), seconds: a.every((x) => x.seconds != null) ? mean(a.map((x) => x.seconds)) : null, cost: a.every((x) => x.costUsd != null) ? mean(a.map((x) => x.costUsd)) : null }))
    .sort((a, b) => b.points - a.points || (a.seconds ?? 1e9) - (b.seconds ?? 1e9));
}

export const passRate = (list) => (list.length ? list.filter((x) => x.pass).length / list.length : null);
