# Foil Bench Leaderboard · AI 编程选手排行榜

Foil Bench 让 AI 编程选手去修一套祖传代码里的 bug，比谁修得好、修得快、修得省。这个仓库是它的展示网站和成绩数据，每位选手由编程工具、模型和思考强度三项组成。

Foil Bench is a benchmark for AI coding agents fixing bugs in a legacy codebase. This repo holds the leaderboard site and the results data, ranked by score, time and cost. The site is in Chinese.

[![红底插画：击剑选手一剑刺中一堆旧代码窗口，标题是“谁能修好祖传代码？”](public/og.png)](https://foil.tiantianflow.dev/leaderboard/)

**[打开网站](https://foil.tiantianflow.dev/leaderboard/)** · [规则和难度](https://foil.tiantianflow.dev/leaderboard/rules.html) · [选手](https://foil.tiantianflow.dev/leaderboard/contestants.html) · [两两对阵](https://foil.tiantianflow.dev/leaderboard/duel.html) · [游戏和短片](https://foil.tiantianflow.dev/leaderboard/works.html)

## 网站上有什么

- **排行榜：** 代码题、带队题、视觉题各看各的，默认是最新版，旧版本点进去看。计分的题型按总分、通关时间、通关费用等分开排，没改过的题沿用老成绩。
- **选手卡：** 用的什么工具、什么模型、多高的思考强度，考过哪些题，每题第几轮修好。
- **战斗力：** 选手卡上的五项能力值，由 [Arena](https://arena.ai/leaderboard/agent) 的公开数据换算，和考试成绩分开。[怎么算、怎么一键更新](docs/abilities.md)。
- **对阵：** 任选两位选手，同一道题摆在一起比。
- **作品：** 模型写的游戏可以直接玩，短片可以并排看。作品只展示，不计分。

## 看成绩前要知道

- 题面、代码和答案不公开。一旦公开，它们会进到以后模型的训练数据里，考试就失效了。这里只有机制、难度和成绩。
- 题不多，很多题每位选手只考过一次，名次里有运气的成分。
- 总榜只排考满全部题目的选手，只考了几题的列在榜下。
- 通关时间和费用按每得 1 分折算。在订阅里跑的场次按官网 API 价格折算，一起进费用榜。

## 在本地打开

需要 Node 20 以上，不用装任何依赖。

```bash
node build.mjs      # 校验数据并生成 dist/
node serve.mjs      # 打开 http://127.0.0.1:4173/foil-leaderboard/
node --test         # 计分测试
node build.mjs --bundle   # 整站装进一个 index.html（dist-preview/），用来私下预览
```

页面全部由 `data/` 里的 JSON 生成。加选手、成绩、题库版本或作品，照着[数据怎么改](docs/data.md)做，不用碰页面代码。

## 发布

网址是 https://foil.tiantianflow.dev/leaderboard/ ，对所有人公开。

- **平时：** 改动走 PR，合并进 main 就自动发布。校验不过不会发，线上保持原样。
- **重发：** Actions → site → Run workflow，分支选 main。
- **换域名：** 同时改 `data/site.json` 的 `url`，分享到社媒的预览图靠它。
- **观察数据：** 生成页由 `build.mjs` 带上 PostHog snippet。US Cloud 项目 id 是 `840501`，ingest host 是 `https://us.i.posthog.com`。项目 token 是给浏览器的公开写入 key，写在 `POSTHOG_PROJECT_TOKEN`。不要把个人 API key 或兑换码写进仓库。

## 参与

发现成绩写错、页面显示不对，欢迎提 issue 或 PR，先看一眼 [CONTRIBUTING.md](CONTRIBUTING.md)。看到不该公开的内容，按 [SECURITY.md](SECURITY.md) 私下告诉我们。

## 许可证

| 内容 | 许可证 |
| --- | --- |
| 网站代码，以及 `public/works/` 里游戏的代码 | [Apache-2.0](LICENSE) |
| `data/` 里的成绩和文字，`public/works/` 里的截图和短片 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，引用时写明 Foil Bench 并附上本仓库链接 |
| `data/ability-values.json` 里的读数，来自 Arena 的 [lmarena-ai/leaderboard-dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，引用时写明 Arena |
| `public/fonts/` 里的标题字体，由得意黑（Smiley Sans）切片并改名而来 | [OFL 1.1](public/fonts/OFL.txt) |

游戏、截图和短片出自参赛模型，这类内容在有些地区可能没有版权，这里授权的只是仓库作者拥有的那部分权利。模型和工具的名字归各自的公司，本站和它们没有从属关系。
