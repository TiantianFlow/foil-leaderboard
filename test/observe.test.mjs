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
  for (const page of [home, board]) {
    assert.match(page, /posthog\.init/);
    assert.match(page, new RegExp(snippetMark));
    assert.match(page, /var token="phc_BBjaw854gxkikZL67DmykrxmuVNMrnJy6gS3S8Cz4NCu"/);
    assert.match(page, /api_host:apiHost/);
    assert.match(page, /https:\/\/us\.i\.posthog\.com/);
    assert.doesNotMatch(page, /cookieless_mode/);
    assert.match(page, /if\(!token\|\|token\.indexOf\("phc_"\)!==0\)return/);
  }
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
