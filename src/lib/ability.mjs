// 能力值：外部数据换算成 0–100。规则在 data/abilities.json，读数在 data/ability-values.json。
import { t } from './i18n.mjs';

const clamp = (v) => Math.min(100, Math.max(0, v));

// 刻度两端写死在规则里，加了新选手，老选手的分不会跟着变。
export function scaled({ type, zero, full }, v) {
  if (v == null) return null;
  const f = type === 'log' ? Math.log : (x) => x;
  return clamp(((f(v) - f(zero)) / (f(full) - f(zero))) * 100);
}

export function ability(db, contestantId) {
  const { items, match, missing } = db.abilities; const hit = match[contestantId];
  if (!hit) return { arena: null, items: [], total: null, reason: missing[contestantId] ?? t(db.lang === 'en' ? 'en' : 'zh', 'missingAbility') };
  const list = items.map((x) => { const raw = db.abilityValues.metrics[x.id]?.values[hit.arena] ?? null; return { ...x, raw, value: scaled(x.scale, raw), published: db.abilityValues.metrics[x.id]?.published ?? null }; });
  const whole = list.every((x) => x.value != null); const weights = list.reduce((a, x) => a + x.weight, 0);
  // 缺一项就不算综合分：拿剩下几项硬凑，会和别人不可比。
  return { arena: hit.arena, note: hit.note, items: list, total: whole ? list.reduce((a, x) => a + x.value * x.weight, 0) / weights : null };
}
