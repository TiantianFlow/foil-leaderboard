# foil-leaderboard

Foil Bench 的展示网站：题库介绍、排行榜、选手身份卡、两两对阵、游戏和短片。

纯静态，没有任何依赖，Node 20 以上就能跑。所有内容都来自 `data/`，加选手、成绩、题库版本、作品都不用改页面代码。

```bash
node build.mjs      # 校验数据并生成 dist/
node serve.mjs      # 打开 http://127.0.0.1:4173/foil-leaderboard/
node --test         # 计分测试
node build.mjs --bundle   # 整站装进一个 index.html（dist-preview/），用来私下预览
```

## 改数据

| 想做什么 | 改哪里 |
| --- | --- |
| 改等级名字、机会、每轮给分、颜色 | `data/tiers.json`，改 `name` 一处，全站跟着变 |
| 加一位选手 | `data/contestants.json` 加一行：harness、模型、思考强度。没有的先加到 `harnesses.json`、`models.json`、`efforts.json` |
| 加一场成绩 | `data/runs/` 新建一个文件，见下面 |
| 加一版题库 | `data/tasks.json` 加题号和等级，`data/banks/` 新建一个文件 |
| 加一张榜 | `data/boards.json` 加一项。用到新算法时，在 `src/lib/score.mjs` 的 `metrics` 里加一个函数，并在 `src/pages.mjs` 的 `METRIC_FMT` 里写显示格式 |
| 加一件作品 | 文件放 `public/works/<作品 id>/`，再在 `data/works/` 新建同名 JSON，`pack` 写用的哪版视觉题面 |
| 视觉题改了题面 | `data/packs.json` 加一版。视觉题和题库各有各的版本号，互不影响 |
| 改首页默认题库、默认榜单、默认对阵 | `data/site.json` |

一场成绩长这样，文件名和 `id` 一致：

```json
{
  "id": "v2.5-2026-12-22-codex-gpt-6-luna-max-1",
  "bank": "v2.5",
  "contestant": "codex-gpt-6-luna-max",
  "date": "2026-12-22",
  "status": "valid",
  "seconds": 900,
  "cost": { "basis": "metered", "usd": 0.42 },
  "results": [
    { "task": "Q01", "rounds": ["pass"], "seconds": 300, "costUsd": 0.12 },
    { "task": "Q07", "rounds": ["regression", "pass"], "seconds": 600, "costUsd": 0.30 }
  ]
}
```

- `rounds` 每轮一项：`pass` 修好了，`regression` 修好了但碰坏了别处，`fail` 没修好。
- 分数不用写，构建时按等级和第几轮算。
- 在订阅里跑的场次，`cost` 写 `{ "basis": "subscription" }`，不要写成 0 元。知道折算价可以加 `equivalentUsd`。
- 单题用时或费用没记录，就把那一项留空，不要填 0。
- 作废的场次写 `"status": "void"` 和 `note`，不计入任何榜。
- v2.5 出成绩后，把 `data/banks/v2.5.json` 的 `status` 改成 `scored`，`data/site.json` 的 `defaultBank` 改成 `v2.5`。

引用不存在、轮次超过机会数、各题加起来和总数对不上、缺图，构建都会停下来并指出是哪个文件。

题号固定用 Q01、Q02 这样的流水号，不带等级，同一道题在不同题库版本里编号不变，新题接着往后编。等级只写在 `data/tasks.json`。

## 排名规则

- 每个题库版本单独排。
- `coverage: "full"` 的榜只排考满全部题目的选手，其余列在榜下，写明考了哪几题。
- 同一位选手考过几场，每题取平均。
- 时间和费用按“每得 1 分”算，没通关的题也计入。

## 不要放进这个仓库

题面、系统代码、答案、缺陷说明、新旧题号对照、题库仓库的提交号，以及考场机器、网关、线路、账号信息。构建会拦下内网地址、邮箱、本机路径和密钥，但拦不住题目内容，要靠 review。

## 发布

网址是 https://tiantianflow.github.io/foil-leaderboard/ ，对所有人公开。

- **平时：** 改动走 PR，合并进 main 就自动发布。校验不过不会发，线上保持原样。
- **重发：** Actions → site → Run workflow，分支选 main。
- **第一次：** 仓库 Settings → Pages，Source 选 GitHub Actions，只用选一次。仓库要保持私有，GitHub 账号得是付费版。
- **换域名：** 同时改 `data/site.json` 的 `url`，分享到社媒的预览图靠它。

## 以后要加的

- 访客统计：Pages 没有自带的。接第三方时，在 `build.mjs` 的 `doc()` 里加脚本。
- 点赞：选手和作品的 `id` 固定不变，可以直接当点赞的键。Pages 只放静态文件，点赞数要另找地方存。

## 版权

标题字体是得意黑（Smiley Sans）的分片改名版，OFL 1.1，许可证在 `public/fonts/OFL.txt`。
