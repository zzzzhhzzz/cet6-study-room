# 六级自习室 · 本地文件规范 v2

这套接口只交换文件。网页双击即可运行。没有服务器或模型密钥。读取者可以用任意编程语言，也可以直接读 Markdown。编码为 UTF-8，日期是学习者本地日期 `YYYY-MM-DD`，时间戳使用带时区的 ISO 8601 字符串。

## 一次交接

1. 用空白测试环境导入 [两轮批改](examples/knowledge-v2.md)。确认后会有单词 `urban-count`、翻译 `urban-reuse` 和两处独立的复盘点。
2. 在「资料库 → 个人资料夹」连接项目外的空目录。网页会写出 [这样的文件夹](examples/sample-library/)。Agent 读取已同步的 `library.json`，不要依赖浏览器的存储键。
3. 把 [一处回忆](examples/one-point.json) 或 [两题清单](examples/agent-plan.json) 原样放进目录的 `inbox/`。回到网页或点「立即同步」，清单会出现在复盘台。也可以从「导入清单」直接选文件。
4. 实际揭晓并标记后，等网页显示已同步。读取 `records/events.json` 或索引的 `backup.events`，用 `planId` 查这一次。另一路径完成了同一复盘点时，按当天所有来源的记录统计。

## 目录和可信边界

| 路径 | 写入者 | 契约 |
| --- | --- | --- |
| `library.json` | 网页 | `kind=library`、`version=2`、`libraryId`、递增的 `revision`、`updatedAt`、`files`、`backup`、`hash` |
| `knowledge/<page>.md` | 网页，学习者可手动编辑 | 每模块一个表，按编号和时间保留各版，修改进入预览。删除一行不会删题 |
| `records/events.json`、`records/marks.json` | 网页 | 分别包含历史事件 `events` 与当前位置、收藏、标记等 `state` |
| `plans/schedule.json`、`plans/lists.json` | 网页 | `review.cards`、`review.preferences` 和清单数组 `plans` |
| `inbox/*` | 用户授权的助手 | 只新增 Markdown、知识增量 JSON 或复盘清单 JSON，每文件最多 2 MiB，不接受记录和备份 |
| `backups/`、`exports/` | 网页或学习者 | 前者存私人快照，后者供用户存放自己导出的文件。浏览器下载位置可能另有设置 |

索引是最后提交的完整恢复点。`files` 是上述十份镜像按相对路径列出的原始 UTF-8 字节 SHA-256，`hash` 为移除顶层 `hash` 后按原键顺序使用 JavaScript `JSON.stringify` 紧凑序列化再取 SHA-256 的十六进制小写结果。摘要用于发现意外损坏，不提供身份认证。建议同一批读取使用索引内的备份，避免同时读取变更中的镜像。

备份含 `kind:"backup"`、`version:2`、`libraryId`、`updatedAt`、`imports`、`catalog`、`state`、`review`、`events`、`plans`。`catalog` 仅列出涉及过的内置题，全部内置题仍随程序发布。备份包含隐私，请勿上传或当作分享包。索引与备份读取上限 64 MiB。浏览器本机存储配额可能更小。未确认的收件箱文件、手工编辑和旧备份请另外保留。

## 1　知识增量

直接交付 [Markdown](IMPORT.md) 即可。JSON 传输时仅包装文本。

```json
{"kind":"knowledge-delta","version":2,"markdown":"## 单词\n\n| 编号 | 单词 | 释义 |\n| --- | --- | --- |\n| word-reuse | reuse | 再次使用 |"}
```

`backup.imports[]` 的 `id` 为不随题目、分组和顺序改变的永久编号。`page` 为 `words`、`translation`、`writing`、`reading`、`exam` 或 `listening`。`data` 是当前稿，`revisions[]` 从早到晚保存旧稿，每版有 `data` 和可选的 `addedOn`。`addedOn` 为首次收录日，`updatedOn` 为最近追加日，`data.date` 才是有证据的学习日期。`data.tags` 是标签文本，`data.note` 以 `【原译】`、`【个人思考】`、`【AI 推测】` 等标签分段。详见 [提炼规则](.agents/skills/cet6-capture/SKILL.md)。

- 已知编号优先匹配。新编号限 1–96 位 ASCII 字母、数字、横线或下划线，不能使用内置题、`pt-` 前缀及对象保留名称。没有编号时根据原题找候选。预览后才写入，完全重复跳过，有改动按整版追加，同一题的批注和搭配应连同有效原文一起提交。
- `points[]` 含 `id`、`text`、`en`。第一点使用本题编号，后续点由网页生成。旧题只有一个 `data.focus` 时沿用题目编号。跨设备保留这些关联请用完整备份。不要从 Markdown 的顺序重建编号。
- 每句最多积累十个不同表达。`搭配` 列按展示顺序最多四组，更多可用同组词卡和 `【拓展词卡】分组名` 关联。`复盘点` 是参考英文里唯一出现的完整片段，多个片段用中文分号隔开。每次修订最多十处，历次已收录的点仍保留。

## 2　复盘清单

```json
{
  "kind": "review-plan",
  "version": 2,
  "id": "evening-prepositions",
  "title": "城市更新 · 介词",
  "items": [
    {"knowledgeId":"urban-reuse","pointId":"urban-reuse","mode":"cloze"},
    {"knowledgeId":"urban-count","mode":"recall"},
    {"knowledgeId":"urban-reuse","mode":"compare"}
  ]
}
```

- 顶层只允许示例字段及可选的 `date` 与 `description`。日期只影响当天优先展示，全部清单仍可查看。编号用 1–128 位字母、数字、横线和下划线，标题 1–96 字，说明最多 4,096 字。投递使用新编号。`items` 依次执行，长度 1–10,000，不得重复引用同一目标。
- 每项必填 `knowledgeId`，可选 `pointId` 和 `mode`。目标必须已经存在且归属同一题。未指定点时常规回忆取第一点或本题。整句对照单列。引用失效时网页提示检查，先收录知识，再重新同步。
- `recall` 是默认回忆，`cloze` 遮盖指定片段，`phrase` 回顾对应搭配或单词，`compare` 对照原稿。对含复盘点的翻译或作文使用 `compare` 且省略 `pointId`，表示整句对照，不会冲抵其中某个错处。
- 同一复盘点当天完成一次，计入所有引用它的清单。已有内置排期照常推进，到期前成功回忆不推迟日期，没想起从明天重新开始。游戏回程不再次推进。暂停期间仍记录结果，原有排期保留。清单不会强制把未排期的知识加入内置安排。

## 3　复盘记录

以下为说明格式的虚构记录。只有网页根据实际操作追加。

```json
{"kind":"records","version":2,"libraryId":"example","events":[
  {"id":"evt-example","type":"review","source":"agent","day":"2026-03-16","at":"2026-03-16T12:30:01.000Z","knowledgeId":"urban-reuse","pointId":"urban-reuse","planId":"evening-prepositions","mode":"cloze","seconds":18,"attempt":1,"result":true,"note":"我记得是用途改变。"}
]}
```

`id` 是事件编号。按 `knowledgeId` 回看整题，按 `pointId` 看具体错处。整句回忆以 `scope:"whole"` 代替 `pointId`。`source` 区分 `review` 复盘台、`agent` 清单、`module` 单页、`game` 拾羽、`manual` 手动标记。清单可由个人或助手创建。`attempt` 是同一目标已记录的第几次回忆，`result` 是这次的实际结果，`seconds` 是页面计时的经过秒数，包含页面停留。`note` 是可选感想，游戏的 `replay:true` 表示回程。`type:"mark"` 的 `mark` 取 `hard`、`star` 或 `learnt`，布尔 `value` 表示开关。单独感想可识别 `type:"note"`。没有旧记录即未知，禁止反推旧成绩。

## 本地校验与投递

在项目根目录使用 Node.js，`LIB` 是已授权的个人目录，`FILE` 是位于项目外的文件。只读操作也接受导出的备份。仅在学习者要求将资料送入知识库时执行最后一行。

```sh
tool=.agents/skills/cet6-library/scripts/library.cjs
node "$tool" summary "$LIB"
node "$tool" find "$LIB" "城市更新"
node "$tool" events "$LIB" "urban-reuse"
node "$tool" check "$LIB" "$FILE"
node "$tool" deliver "$LIB" "$FILE"
```

`deliver` 只创建新的收件箱文件，不覆盖原件。清单校验与网页共用 `vault.js`，增量复用 `markdown.js` 与 `imports.js`。出现版本错误、冲突或身份不明的目录时保留两个版本，让学习者在网页核对。目录授权与冲突处理见 [FOLDER.md](FOLDER.md)。
