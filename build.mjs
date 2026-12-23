// node build.mjs            → dist/          每页一个 HTML，相对链接，放在任何子路径下都能用
// node build.mjs --bundle   → dist-preview/  整站装进一个 index.html，用于私有预览
// node build.mjs --check    → 只校验数据和链接，不写文件
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, validate, visible } from './src/lib/data.mjs';
import { html, raw } from './src/lib/html.mjs';
import { pages, shell } from './src/pages.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const bundle = process.argv.includes('--bundle'); const check = process.argv.includes('--check');
const fail = (list) => { console.error(`构建停止，有 ${list.length} 个问题：\n${list.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); };

const data = load(root);
const errors = validate(data, root);
if (errors.length) fail(errors);
const db = visible(data);

const all = pages(db); const routes = new Set(all.map((p) => p.route)); const broken = [];
const slug = (route) => (route === 'index.html' ? 'home' : route.replace(/\.html$/, '').replace(/[^a-zA-Z0-9]+/g, '-'));
function context(from) {
  const up = '../'.repeat(from.split('/').length - 1);
  return {
    url(route, query, hash) {
      if (!routes.has(route)) broken.push(`${from} 链到不存在的页面 ${route}`);
      if (bundle) return `#${slug(route)}`;
      const rel = posix.relative(posix.dirname(from), route) || route;
      return rel + (query ? `?${new URLSearchParams(query)}` : '') + (hash ? `#${hash}` : '');
    },
    asset(path) {
      if (!existsSync(join(root, 'public', path))) broken.push(`${from} 用到不存在的文件 public/${path}`);
      return `${bundle ? '' : up}assets/${path}`;
    },
  };
}

const css = readFileSync(join(root, 'src/site.css'), 'utf8'); const js = readFileSync(join(root, 'src/site.js'), 'utf8');
// 样式和脚本的地址带上内容指纹：内容一变地址就变，浏览器不会拿旧样式去配新页面。
const v = (text) => (bundle ? '' : `?v=${createHash('sha256').update(text).digest('hex').slice(0, 10)}`); const fonts = readFileSync(join(root, 'public/fonts/fonts.css'), 'utf8');
const out = join(root, bundle ? 'dist-preview' : 'dist');
const files = new Map();
// PostHog 项目 token 是给浏览器用的公开写入 key，可以放在静态页里。项目 id 给看板用，snippet 初始化不需要它。
// 不要把个人 API key 或兑换码写进这里。US Cloud。地区要 GeoIP，所以不用 cookieless_mode: "always"。
const POSTHOG_PROJECT_TOKEN = 'phc_BBjaw854gxkikZL67DmykrxmuVNMrnJy6gS3S8Cz4NCu';
const POSTHOG_PROJECT_ID = '840501';
const POSTHOG_API_HOST = 'https://us.i.posthog.com';
const POSTHOG_LOADER = `!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);`;
const observeSnippet = () => {
  const token = JSON.stringify(POSTHOG_PROJECT_TOKEN); const apiHost = JSON.stringify(POSTHOG_API_HOST);
  return `<script>/* PostHog snippet: visitors, funnel, dwell, region. */${POSTHOG_LOADER}(function(){var token=${token};var apiHost=${apiHost};if(!token||token.indexOf("phc_")!==0)return;var host=location.hostname;if(host==="localhost"||host===["127","0","0","1"].join("."))return;posthog.init(token,{api_host:apiHost,defaults:"2026-08-30",capture_pageleave:true,disable_session_recording:true});})();</script>`;
};
const doc = (ctx, page, body, extra = '') => {
  const title = page.title ? `${page.title} · ${db.site.name}` : `${db.site.name}：${db.site.tagline}`; const abs = db.site.url && !bundle ? db.site.url.replace(/\/?$/, '/') : '';
  const up = bundle ? '' : '../'.repeat(page.route.split('/').length - 1);
  return `<!DOCTYPE html>\n${html`<html lang="${db.site.lang}"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${page.description}">${bundle ? html`<meta name="claude:search" content="Foil Bench 排行榜网站的预览。AI 编程模型修老代码的考试成绩：题库机制、总分、通关时间、通关费用榜单，选手身份卡，两两对阵，以及可以玩的黄金矿工小游戏和鹈鹕短片。击剑主题，红白黑配色。">` : ''}
<meta property="og:title" content="${title}"><meta property="og:description" content="${page.description}"><meta property="og:type" content="website">${abs && page.route !== '404.html' ? html`<link rel="canonical" href="${abs}${page.route === 'index.html' ? '' : page.route}"><meta property="og:url" content="${abs}${page.route}"><meta property="og:image" content="${abs}assets/og.png"><meta name="twitter:card" content="summary_large_image">` : ''}
${page.route === '404.html' && !bundle ? raw(`<script>/* 404 会出现在任意深度的地址上，先把相对路径定到站点根目录。github.io 的项目站根目录是第一段路径 */{const m=location.pathname.match(/^\\/[^/]+\\//);document.write('<base href="'+(m&&/(github\\.io|localhost|127\\.0\\.0\\.1)$/.test(location.hostname)?m[0]:'/')+'">')}</script>`) : ''}
<link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="${up}assets/fonts/fonts.css${v(fonts)}"><link rel="stylesheet" href="${up}assets/site.css${v(css)}">${raw(observeSnippet())}</head><body>${body}${raw(extra)}<script src="${up}assets/site.js${v(js)}" defer></script></body></html>`}\n`;
};

if (bundle) {
  const ctx = context('index.html'); const s = shell(db, ctx, null); const home = all[0];
  const tpl = all.map((p) => html`<template data-page="${slug(p.route)}" data-title="${p.title}" data-nav="${p.nav ?? ''}">${p.render(context('index.html'))}</template>`);
  files.set('index.html', doc(ctx, home, html`<div class="preview-note">预览版，只有你能看到</div>${s.header}<main id="main">${home.render(ctx)}</main>${s.footer}${tpl}`));
} else {
  for (const p of all) {
    const ctx = context(p.route); const s = shell(db, ctx, p);
    files.set(p.route, doc(ctx, p, html`<a class="skip" href="#main">跳到正文</a>${s.header}<main id="main">${p.render(ctx)}</main>${s.footer}`));
  }
  files.set('.nojekyll', '');
}
files.set('assets/site.css', css); files.set('assets/site.js', js);
if (broken.length) fail([...new Set(broken)]);

// 公开内容兜底检查：凭据、内网地址、邮箱、本机路径一律不许出现在成品里。
const LEAKS = [[/\b(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2,3}\b/, '内网地址'], [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, '邮箱'], [/(?:\/srv\/|\/opt\/|\/home\/|\/Users\/|\/mnt\/)\w/, '本机路径'], [/\b(?:sk-|ghp_|gho_|github_pat_|xox[abp]-|AKIA)[\w-]{8,}/, '密钥'], [/-----BEGIN [A-Z ]*PRIVATE KEY/, '私钥']];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const texts = [...files].concat(walk(join(root, 'public')).filter((p) => /\.(html|css|js|json|svg|txt|md)$/.test(p) && !p.endsWith('OFL.txt')).map((p) => [p.slice(root.length + 1), readFileSync(p, 'utf8')]));
const leaks = texts.flatMap(([name, text]) => LEAKS.filter(([re]) => re.test(text)).map(([re, what]) => `${name} 里有${what}：${text.match(re)[0]}`));
if (leaks.length) fail(leaks);

// 模板取空了会把 undefined 或 NaN 写进页面，拦在发布前。
const holes = [...files].filter(([name, text]) => name.endsWith('.html') && />[^<]*\b(?:undefined|NaN)\b|="[^"]*\b(?:undefined|NaN)\b/.test(text.replace(/<script[\s\S]*?<\/script>/g, ''))).map(([name]) => `${name} 里有 undefined 或 NaN`);
if (holes.length) fail(holes);

if (!check) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  cpSync(join(root, 'public'), join(out, 'assets'), { recursive: true });
  for (const [name, text] of files) { const p = join(out, name); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); }
}
console.log(`${check ? '检查通过' : `写到 ${out}`}：${all.length} 页，${db.contestants.length} 位选手，${db.runs.length} 场，${db.works.length} 件作品`);
for (const r of db.hidden) console.log(`${r.id} 还没有自己考出来的成绩，页面上先不显示`);
