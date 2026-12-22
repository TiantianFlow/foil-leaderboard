// 所有名次都从 data/runs 现算，数据里不存总分。
export const tierOf = (db, taskId) => db.by.tiers.get(db.by.tasks.get(taskId).tier);
export const pointsFor = (tier, rounds) => { const i = rounds.indexOf('pass'); return i < 0 ? 0 : tier.points[i]; };
export const maxPoints = (db, tasks) => tasks.reduce((a, t) => a + Math.max(...tierOf(db, t).points), 0);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => sum(a) / a.length;
const sumOrNull = (a) => (a.length && a.every((x) => x != null) ? sum(a) : null);

export function attempts(db, { bank, contestant, task } = {}) {
  const out = [];
  for (const run of db.runs) {
    if (run.status !== 'valid' || (bank && run.bank !== bank) || (contestant && run.contestant !== contestant)) continue;
    for (const x of run.results) {
      if (task && x.task !== task) continue;
      const tier = tierOf(db, x.task);
      out.push({ ...x, run, contestant: run.contestant, tier, points: pointsFor(tier, x.rounds), pass: x.rounds.includes('pass') });
    }
  }
  return out;
}

export function summary(db, bankId, contestantId) {
  const bank = db.by.banks.get(bankId);
  const list = attempts(db, { bank: bankId, contestant: contestantId });
  const runs = db.runs.filter((r) => r.bank === bankId && r.contestant === contestantId && r.status === 'valid');
  const perTask = new Map();
  for (const t of bank.tasks) { const a = list.filter((x) => x.task === t); if (a.length) perTask.set(t, { attempts: a, points: mean(a.map((x) => x.points)) }); }
  const covered = [...perTask.keys()];
  return {
    bank, contestant: contestantId, runs, attempts: list, perTask, covered,
    full: covered.length === bank.tasks.length,
    points: sum([...perTask.values()].map((x) => x.points)),
    max: maxPoints(db, covered),
    earned: sum(list.map((x) => x.points)),
    seconds: sumOrNull(runs.map((r) => r.seconds)),
    cost: sumOrNull(runs.map((r) => (r.cost.basis === 'metered' ? r.cost.usd : null))),
    subscription: runs.some((r) => r.cost.basis === 'subscription'),
  };
}

// 新指标加在这里：输入 summary，返回数字；算不出来就返回 null。
export const metrics = {
  points: (s) => s.points,
  firstPassRate: (s) => (s.attempts.length ? s.attempts.filter((x) => x.rounds[0] === 'pass').length / s.attempts.length : null),
  secondsPerPoint: (s) => (s.seconds != null && s.earned > 0 ? s.seconds / s.earned : null),
  costPerPoint: (s) => (s.cost != null && s.earned > 0 ? s.cost / s.earned : null),
};

export function rank(db, bankId, board) {
  const ids = [...new Set(db.runs.filter((r) => r.bank === bankId && r.status === 'valid').map((r) => r.contestant))];
  const all = ids.map((id) => { const s = summary(db, bankId, id); return { id, s, value: metrics[board.metric](s) }; });
  const dir = board.order === 'asc' ? 1 : -1;
  const ok = (x) => x.value != null && (board.coverage === 'any' || x.s.full);
  const ranked = all.filter(ok).sort((a, b) => dir * (a.value - b.value) || a.id.localeCompare(b.id));
  ranked.forEach((x, i) => { x.rank = i && Math.abs(ranked[i - 1].value - x.value) < 1e-9 ? ranked[i - 1].rank : i + 1; });
  const rest = all.filter((x) => !ok(x)).sort((a, b) => b.s.covered.length - a.s.covered.length || b.s.points / b.s.max - a.s.points / a.s.max);
  return { ranked, rest };
}

// 单题最好纪录：只看通关的场次。metric 是 seconds 或 costUsd。
export function record(db, bankId, taskId, metric) {
  return attempts(db, { bank: bankId, task: taskId }).filter((x) => x.pass && x[metric] != null).sort((a, b) => a[metric] - b[metric])[0] ?? null;
}

export function taskTable(db, bankId, taskId) {
  const by = new Map();
  for (const x of attempts(db, { bank: bankId, task: taskId })) (by.get(x.contestant) ?? by.set(x.contestant, []).get(x.contestant)).push(x);
  return [...by].map(([id, a]) => ({ id, attempts: a, points: mean(a.map((x) => x.points)), seconds: a.every((x) => x.seconds != null) ? mean(a.map((x) => x.seconds)) : null, cost: a.every((x) => x.costUsd != null) ? mean(a.map((x) => x.costUsd)) : null }))
    .sort((a, b) => b.points - a.points || (a.seconds ?? 1e9) - (b.seconds ?? 1e9));
}

export const passRate = (list) => (list.length ? list.filter((x) => x.pass).length / list.length : null);
