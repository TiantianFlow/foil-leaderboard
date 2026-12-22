# 数据怎么改

选手、成绩、题库版本和作品都在 `data/` 里，改完跑一次 `node build.mjs`，网站就跟着变。可以公开什么、不能公开什么，见 [CONTRIBUTING.md](../CONTRIBUTING.md)。

## 改数据

| 想做什么 | 改哪里 |
| --- | --- |
| 改等级名字、机会、每轮给分、颜色 | `data/tiers.json`，改 `name` 一处，全站跟着变 |
| 加一位选手 | `data/contestants.json` 加一行：harness、模型、思考强度。没有的先加到 `harnesses.json`、`models.json`、`efforts.json`。再到 `data/abilities.json` 写上它在 Arena 的名字，没有就写原因 |
| 更新或调整能力值 | 跑 `node scripts/update-abilities.mjs`，规则见 [abilities.md](abilities.md) |
| 加一场成绩 | `data/runs/` 新建一个文件，见下面 |
| 出一个大版本 | `data/releases/` 新建一个文件，列出每道题用第几版，见[大版本和小版本](#大版本和小版本)。新题先到 `data/tasks.json` 加题号和等级 |
| 加一张榜 | `data/boards.json` 加一项。用到新算法时，在 `src/lib/score.mjs` 的 `metrics` 里加一个函数，并在 `src/pages.mjs` 的 `METRIC_FMT` 里写显示格式 |
| 加一件作品 | 文件放 `public/works/<作品 id>/`，再在 `data/works/` 新建同名 JSON，`revision` 写考的是第几版题 |
| 改首页默认大版本、默认榜单、默认对阵 | `data/site.json` |

一场成绩长这样，文件名和 `id` 一致：

```json
{
  "id": "v2.5-2026-12-22-codex-gpt-6-luna-max-1",
  "release": "v2.5",
  "network": "open",
  "contestant": "codex-gpt-6-luna-max",
  "date": "2026-12-22",
  "status": "valid",
  "seconds": 900,
  "cost": { "basis": "metered", "usd": 0.42 },
  "results": [
    { "task": "Q01", "revision": 1, "rounds": ["pass"], "seconds": 300, "costUsd": 0.12 },
    { "task": "Q07", "revision": 1, "rounds": ["regression", "pass"], "seconds": 600, "costUsd": 0.30 }
  ]
}
```

- `release` 写考试时用的大版本，`revision` 写那道题当时是第几版，要和大版本的清单一致。
- `network` 写考试时能不能联网：`open` 能，`cut` 断网，不知道写 `unknown`。没断网的场次查过记录、确认没上网，再加 `"audit": { "web": "none" }`；查到上过网就写 `used`；没查过不要写。
- `rounds` 每轮一项：`pass` 修好了，`regression` 修好了但碰坏了别处，`fail` 没修好。
- 分数不用写，构建时按等级和第几轮算。
- 在订阅里跑的场次，`cost` 写 `{ "basis": "subscription" }`，不要写成 0 元。知道折算价可以加 `equivalentUsd`。
- 单题用时或费用没记录，就把那一项留空，不要填 0。
- 作废的场次写 `"status": "void"` 和 `note`，不计入任何榜。
- 没考完也能先放：大版本的 `status` 留 `running`，考了几题就在 `results` 写几题。页面自动写明成绩截至哪天、谁还差哪几题，这些选手先不排名。
- 后来补考的题，加进同一个文件的 `results`，再把 `date`、`seconds`、`cost.usd` 改成新的合计。名单里的选手全部考满后，`status` 改成 `scored`。
- `cost` 只算计入成绩的那几题。断线、重跑和作废场次花的钱不算，两种口径不要混在一张榜里。
- 费用还没核对清楚，就在 `cost` 里加 `"unverified": true`。页面会标“待核对”，先不进费用榜和单题最省纪录。核对完删掉这一行。

引用不存在、轮次超过机会数、各题加起来和总数对不上、缺图，构建都会停下来并指出是哪个文件。

## 大版本和小版本

- **大版本**是一份清单，比如 v2.5，写着考哪几道题、每道用第几版。代码题写 `"kind": "code"`，视觉题写 `"visual"`，不打分。
- **小版本**是每道题自己的 `revision`，从 1 开始数。题面、给选手的材料或判分有实质变化才加一，改错别字不加。共用的系统代码变了，用到它的题都加一。

```json
"release": "v2.5",
"network": "open",
"tasks": {
  "Q01": { "kind": "code", "revision": 1 },
  "V-01": { "kind": "visual", "revision": 1 }
}
```

出新大版本时，老成绩不用搬，也不用改。构建会自己算哪些能沿用：

- 题号和小版本都跟新清单一致的成绩，自动算进新版本，场次旁边写“沿用 v2.5 的成绩”。
- 一场里只有几道题对得上，就只取那几道，用时和费用按单题记录重新加。缺单题记录就不算时间和费用。
- 新版本是断网考的（`"network": "cut"`），没断网或不知道的老成绩只有写了 `"audit": { "web": "none" }` 才沿用。
- `"archive": true` 的老版本单独存档，不往后带，也不收别的版本的成绩。v2.4 就是这样，它的题没有 `revision`。
- 作品不打分，小版本相同就沿用，作品页标出考的时候断没断网。并排对比时两边的小版本或联网情况不同，页面会提醒。

名字以 `-dev` 结尾的版本还没发布，构建会拦下，定稿了再加。清单里也只留 `kind` 和 `revision`，其他字段不要带过来。

题号固定用 Q01、Q02 这样的流水号，不带等级，同一道题在不同题库版本里编号不变，新题接着往后编。等级只写在 `data/tasks.json`。

## 排名规则

- 每个大版本单独排，排的是小版本和它的清单一致的成绩。
- `coverage: "full"` 的榜只排考满全部题目的选手，其余列在榜下，写明考了哪几题。
- 同一位选手考过几场，每题取平均。
- 时间和费用按“每得 1 分”算，没通关的题也计入。

## 以后要加的

- 访客统计：Pages 没有自带的。接第三方时，在 `build.mjs` 的 `doc()` 里加脚本。
- 点赞：选手和作品的 `id` 固定不变，可以直接当点赞的键。Pages 只放静态文件，点赞数要另找地方存。
