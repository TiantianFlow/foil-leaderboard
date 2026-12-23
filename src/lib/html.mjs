// 极小的 HTML 模板：插值默认转义，raw() 和 html`` 的结果原样输出。
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = (v) => (v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Raw ? v.s : esc(v));
export const html = (s, ...v) => raw(s.reduce((out, part, i) => out + part + (i < v.length ? show(v[i]) : ''), ''));
export const json = (o) => raw(JSON.stringify(o).replace(/</g, '\\u003c'));

import { t } from './i18n.mjs';

let lang = 'zh';
export const setLang = (next) => { lang = next === 'en' ? 'en' : 'zh'; };
export const getLang = () => lang;

export const duration = (s) => (s == null ? t(lang, 'noRecordValue') : s < 90 ? t(lang, 'seconds', { n: Math.round(s) }) : s < 5400 ? t(lang, 'minutes', { n: (s / 60).toFixed(1) }) : t(lang, 'hours', { n: (s / 3600).toFixed(1) }));
export const usd = (v) => (v == null ? t(lang, 'noRecordValue') : v === 0 ? '$0' : v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`);
export const num = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(2)));
export const date = (d) => { const [y, m, dd] = d.split('-').map(Number); const mon = t(lang, 'months').split(' ')[m - 1]; return t(lang, 'dateFmt', { y, m, d: dd, mon }); };
export const range = ([a, b]) => (a === b ? `${a}` : `${a}–${b}`);
