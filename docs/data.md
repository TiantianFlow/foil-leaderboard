# 数据怎么改

选手、成绩、题库版本和作品都在 `data/` 里，改完跑一次 `node build.mjs`，网站就跟着变。可以公开什么、不能公开什么，见 [CONTRIBUTING.md](../CONTRIBUTING.md)。

## 改数据

| 想做什么 | 改哪里 |
| --- | --- |
| 改等级名字、机会、每轮给分、颜色 | `data/tiers.json`，改 `name` 一处，全站跟着变 |
| 加一位选手 | `data/contestants.json` 加一行：harness、模型、思考强度。没有的先加到 `harnesses.json`、`models.json`、`efforts.json`。再到 `data/abilities.json` 写上它在 Arena 的名字，没有就写原因 |
| 更新或调整能力值 | 跑 `node scripts/update-abilities.mjs`，规则见 [abilities.md](abilities.md) |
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

## 以后要加的

- 访客统计：Pages 没有自带的。接第三方时，在 `build.mjs` 的 `doc()` 里加脚本。
- 点赞：选手和作品的 `id` 固定不变，可以直接当点赞的键。Pages 只放静态文件，点赞数要另找地方存。
