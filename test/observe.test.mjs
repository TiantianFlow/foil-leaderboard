import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const snippetMark = 'PostHog snippet: visitors, funnel, dwell, region';

test('生成页从共用外壳带上 PostHog snippet，并用项目 token 初始化', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'pipe' });
  const home = readFileSync(join(root, 'dist/index.html'), 'utf8');
  const board = readFileSync(join(root, 'dist/banks/v2.5-score.html'), 'utf8');
  const enHome = readFileSync(join(root, 'dist/en/index.html'), 'utf8');
  for (const page of [home, board, enHome]) {
    assert.match(page, /posthog\.init/);
    assert.match(page, new RegExp(snippetMark));
    assert.match(page, /var token="phc_BBjaw854gxkikZL67DmykrxmuVNMrnJy6gS3S8Cz4NCu"/);
    assert.match(page, /api_host:apiHost/);
    assert.match(page, /https:\/\/us\.i\.posthog\.com/);
    assert.doesNotMatch(page, /cookieless_mode/);
    assert.match(page, /if\(!token\|\|token\.indexOf\("phc_"\)!==0\)return/);
  }
});

test('中文首页有语言切换，英文首页在 /en/，导航留在当前语言', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'pipe' });
  const zh = readFileSync(join(root, 'dist/index.html'), 'utf8');
  const en = readFileSync(join(root, 'dist/en/index.html'), 'utf8');
  assert.match(zh, /lang="zh-CN"/);
  assert.match(zh, /class="lang"/);
  assert.match(zh, /href="en\/index\.html"/);
  assert.match(zh, />English</);
  assert.match(en, /lang="en"/);
  assert.match(en, /Who can fix the legacy code/);
  assert.match(en, /href="\.\.\/index\.html"/);
  assert.match(en, /href="rules\.html"/);
  assert.doesNotMatch(en, /href="\.\.\/rules\.html"/);
  assert.match(en, /Moonshot|Zhipu|Contestants/);
});

test('对比页切换画面时，模板 fill 不被局部函数遮住', () => {
  const js = readFileSync(join(root, 'src/site.js'), 'utf8');
  const compare = js.slice(js.indexOf('function compare'), js.indexOf('const init'));
  assert.match(compare, /fill\(ui\.optionRev/);
  assert.match(compare, /fill\(ui\.mixedRev/);
  assert.doesNotMatch(compare, /const fill = /);
  assert.match(compare, /sel\.a\.onchange = draw/);
  assert.match(compare, /sel\.b\.onchange = draw/);
});

test('Pages 根 404 换成对应语言的文档，游戏标题不拆成单字', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'pipe' });
  const wrap = readFileSync(join(root, 'dist/404.html'), 'utf8');
  assert.match(wrap, /DOMParser/);
  assert.match(wrap, /Page not found · Foil Bench/);
  assert.match(wrap, /没有这一页 · Foil Bench/);
  assert.doesNotMatch(wrap, /document\.open\(/);
  const i18n = readFileSync(join(root, 'public/game-i18n.js'), 'utf8');
  assert.match(i18n, /'黄金矿工': 'Gold Miner'/);
  assert.doesNotMatch(i18n, /'黄': 'G'/);
  assert.doesNotMatch(i18n, /'金': 'G'/);
  assert.doesNotMatch(i18n, /'矿': 'M'/);
  assert.doesNotMatch(i18n, /'工': 'W'/);
});

test('根路径跳转页和游戏 iframe 页不带 PostHog snippet', () => {
  const redirect = readFileSync(join(root, '.github/pages-index.html'), 'utf8');
  assert.doesNotMatch(redirect, /posthog/i);
  const works = join(root, 'public/works');
  for (const name of readdirSync(works)) {
    const game = join(works, name, 'game/index.html');
    try {
      const html = readFileSync(game, 'utf8');
      assert.doesNotMatch(html, /posthog/i, game);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
});
