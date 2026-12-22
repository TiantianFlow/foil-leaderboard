# 能力值怎么算、怎么更新

选手卡上的“战斗力”和五项能力值来自 [Arena](https://arena.ai/leaderboard/agent) 的公开数据，不是 Foil Bench 的考试成绩，不进任何排行榜。

## 一键更新

需要 Node 20 以上和能上网的电脑，不用密钥，不用装依赖。

```bash
node scripts/update-abilities.mjs         # 取最新读数，写进 data/ability-values.json，并列出哪些变了
node build.mjs                            # 校验并生成网站
```

看过变化没问题，就照平时的流程开 PR。只想先看看会变什么，加 `--dry`，不写文件。

取数失败、数据集换了列名，或者同一个型号出现两行，脚本都会停下来，原来的文件不动。

## 规则

规则都在 [`data/abilities.json`](../data/abilities.json)，页面和脚本读的是同一份。

| 能力 | 占比 | Arena 的指标 | 数据集里的位置 | 0 分 → 100 分 | 对应我们考的 |
| --- | --- | --- | --- | --- | --- |
| 拿得下 | 40% | Task Outcome 指数：任务办成没有，用户夸还是骂 | `agent_task_outcome`，`code`，`index_score` | 800 → 1600 | 得分 |
| 一点就通 | 20% | Steerability：用户要费多少劲纠正它，越省劲越高 | `agent_steerability`，`overall`，`score` | −0.25 → +0.25 | 几轮修好 |
| 手脚利索 | 20% | Tool Use 指数：读写文件、跑命令出错少，也少重复读 | `agent_tool_efficiency`，`code`，`index_score` | 900 → 1300 | 动手改的过程，我们不单独打分 |
| 会过日子 | 10% | 每个任务的费用中位数，越低越好 | `agent`，`overall`，`cost_per_task_p50` | $20 → $0.02 | 通关费用 |
| 不啰嗦 | 10% | 每个任务输出 token 的中位数，越低越好 | `agent`，`overall`，`output_tokens_per_task_p50` | 40 万 → 4 千 | 通关时间，只是近似 |

指标的定义见 Arena 的 [Agent Arena Index](https://arena.ai/blog/introducing-the-agent-arena-index)、[信号说明](https://arena.ai/resources/agent-arena-signals)和 [Tool Use 新信号](https://arena.ai/blog/new-tool-use-signals)。

**换算：**

- 前三项按直线换算：`(读数 − 0 分刻度) ÷ (100 分刻度 − 0 分刻度) × 100`。
- 费用和 token 先取对数，再按同样的办法换算，所以每省一半，加的分一样多。
- 低于 0 按 0 算，高于 100 按 100 算。
- 战斗力是五项按占比加权的平均，用没取整的分算，最后才取整。

**刻度是定死的。** 加了新选手，老选手的分不会变。Arena 发布新读数，分才会变。刻度按 2026 年 12 月 21 日榜上各模型的范围取整定下，两头留了余量。以后很多选手挤到 0 或 100，再开 PR 改刻度。

**缺数据就空着。** 五项缺一项，那一项写“暂无”，战斗力也不算。

拿 GPT-6.3 Astra max 的 12 月 21 日读数验算一遍：

| 能力 | 读数 | 分 | 占比 |
| --- | --- | --- | --- |
| 拿得下 | 1,520 | 90.0 | 40% |
| 一点就通 | +0.163 | 82.7 | 20% |
| 手脚利索 | 1,231 | 82.7 | 20% |
| 会过日子 | $3.98 | 23.4 | 10% |
| 不啰嗦 | 35,526 | 52.6 | 10% |
| **战斗力** |  | **76.7，写成 77** | 100% |

## 选手和 Arena 的型号怎么对

`data/abilities.json` 的 `match` 写着每位选手对应 Arena 上的哪个名字，型号和思考强度都要一致。对不上的写进 `missing`，说明原因，卡片上会写“暂无”。不要拿相近的型号或别的思考强度顶替。

Arena 用的是自己的兵器，所以能力值量的是模型。同一个模型、同一档思考强度，换了兵器，能力值也一样。

加选手时先查 Arena 上的准确叫法，再写进 `match`，然后跑一次更新：

```bash
node scripts/update-abilities.mjs --find opus
```

## 改名字、占比或指标

改 `data/abilities.json` 就行。`weight` 加起来必须是 100，不然构建会停。换了 `metric` 要重跑一次更新脚本。`log` 刻度的两头都要大于 0。

## 来源和许可

读数来自 Arena 公开数据集 [lmarena-ai/leaderboard-dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset)，许可证是 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，0 到 100 的分是我们换算的。再转载时请同时写明 Arena。Arena 没有参与，也没有认可这套换算。
