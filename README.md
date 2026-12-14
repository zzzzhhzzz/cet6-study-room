<h1 align="center">六级自习室 2.0</h1>
<p align="center">
  <strong>把写过的译文、收到的批改、当时的想法，放回同一道题里。</strong><br>
  一份可以离线翻阅、带走的英语复习笔记。双击打开，无需账号，也可以全程不用 AI。
</p>
<p align="center">
  <strong><a href="https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip">下载离线版 ZIP ↓</a></strong>
  · <a href="#第一次打开">第一次打开</a>
  · <a href="#导入自己的笔记">导入自己的笔记</a>
  · <a href="#旧版升级">旧版升级</a>
  · <a href="CHANGELOG.md">更新说明</a>
</p>

[![六级自习室首页，点击燕子的羽毛进入单词、翻译等模块](docs/cover.png)](docs/cover.png)

## 第一次打开

**[下载 ZIP](https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip) 并完整解压**，在电脑上双击 `index.html`。可以直接点「开始背词」，也可以用随包附带的两个文件，体验一次从批改到复盘的过程。

> 近年来，越来越多的城市把旧厂房改造成图书馆。<br>
> In recent years, a growing number of cities have turned old factories ____ libraries.

第一次翻译时，示例里的同学把 *into* 写成了 *to*。第二次介词用对了，却把 *have turned* 写成了 *turned*。这两处可以分开回忆，各自安排下次复习。我们把每一处叫作一个**复盘点**。

1. **收录。** 点首页「导入今天的笔记」，选 [examples/knowledge-v2.md](examples/knowledge-v2.md)。[预览](docs/import.png)里有 2 条知识，一张词卡和一道保留两次批改的翻译。把「首次复习」改成「今天开始」，点「确认导入」。
2. **选清单。** 回到「复盘台」，今天共有 **3 条**待复盘，分别是词卡和两个复盘点。点「导入清单」，选 [examples/agent-plan.json](examples/agent-plan.json)。这份清单只挑了其中两项。
3. **先想再看。** 打开「城市更新 · 介词和数量表达」，点「开始复盘」。想好空格里填什么，再点「查看原记录」。展开「历次记录」，就能看到第一次的译文和当时的思考。
4. **记下结果。** 按实际情况点「想起了」或「没想起」。完成清单后回到复盘台，今天还剩 *have turned*。在「复盘记录」里可以找到刚才的结果和感想。

<p align="center">
  <a href="docs/desk.png"><img src="docs/desk.png" width="49%" alt="复盘台的三条到期内容和一份两项清单"></a>
  <a href="docs/review.png"><img src="docs/review.png" width="49%" alt="揭晓 into 后，查看第二次原译、亮点、改进和历次记录"></a>
</p>

## 导入自己的笔记

**有一份生词表。** 点「资料库 → 导入 Markdown → 直接粘贴」。试着复制下面三行，点「预览内容」，核对后确认导入。

```markdown
- keep pace with：跟上……的步伐
- set aside：留出，拨出
- fall short of：未达到
```

**刚让 AI 改完一篇翻译。** 在导入窗口展开「让 AI 把今天的批改整理成笔记」，把整理提示复制到原对话。拿到 `.md` 文件后再回到网页预览。网页不会读取你的聊天。下次重做同一道题，沿用原编号，核对预览中的追加项。相同内容会跳过，旧版本和排期会保留。

**还有作文、阅读、真题或听力材料。** 复制一份[六模块模板](examples/import-template.md)，留下需要的表格，换成自己的材料。也可以先读一份[单句批改样例](examples/translation-review.md)。表头、搭配数量和重复处理规则见[导入指南](IMPORT.md)。

## 按自己的节奏复习

- **今天看什么**　「复盘台」列出到期内容。「复习计划」可以调整间隔或暂停排期。暂停时保留已有日期，仍可用清单和「按日回看」。
- **只想看一个主题**　到「资料库 → 专题与分享」按模块、主题或关键词筛选，勾选后点「创建清单」。同一个复盘点在不同清单里，今天回忆一次就能同时完成。
- **想看看学过什么**　按 `/` 搜题目、搭配、标签或旧批注。「想起了／没想起」记录这次回忆的结果，「会了／不熟」是自己给词卡的标记。两者分开保存。

<p align="center">
  <a href="docs/words.png"><img src="docs/words.png" width="49%" alt="单词闪卡 access，右侧是最近看过的五个词"></a>
  <a href="docs/translation.png"><img src="docs/translation.png" width="49%" alt="翻译页揭晓参考译文，羽毛列出本句四组搭配"></a>
  <br>
  <a href="docs/writing.png"><img src="docs/writing.png" width="49%" alt="作文页对照开头和本篇可复用的表达"></a>
  <a href="docs/feather-game.png"><img src="docs/feather-game.png" width="49%" alt="拾羽游戏，把字母拼回城市更新原句"></a>
</p>
<p align="center"><em>点击羽毛回看词卡或搭配。「拾羽」把自己积累的表达做成一局拼词游戏。</em></p>

<details>
<summary><strong>常用快捷键和听力播放</strong></summary>

| 页面 | 按键 |
| --- | --- |
| 首页 | `Enter` 使用首页主按钮 |
| 学习页 | `←` `→` 上一条、下一条，`空格` 揭晓或收起，`/` 搜索 |
| 单词 | `M` 标记不熟，`K` 标记会了 |
| 翻译、写作 | `M` 收藏当前译句，`K` 标记当前作文句已背 |
| 听力 | `空格` 播放或停止，`R` 对照答案，「显示原文」可单独打开 |
| 复盘清单和到期回顾 | `空格` 揭晓，`M` 没想起，`K` 想起了 |
| 学习和复盘时 | `F` 切换专注模式，`Esc` 退出专注 |

朗读使用设备上的本地英语语音。如果没有声音，可以先看原文，再检查系统有没有安装英语语音。真题页内置原创模拟题，也可以打开自己已有的 PDF。

</details>

## 让自己的 AI 助手参与

能读写本地文件的 AI 助手在这里称为 **Agent**。想让它帮忙选题，先在「资料库 → 个人资料夹 → 选择资料夹」连接一个**项目目录之外的空文件夹**。网页会把知识、复盘记录和清单写到这里。

让助手先读项目里的 [AGENTS.md](AGENTS.md)，只授权它读取需要的个人资料、往 `inbox/` 新建文件。

> 帮我找出这周反复混淆的动词搭配，做一份十五分钟的复盘清单。保留我当时的原译，方便对照。

切回网页，或在「个人资料夹」点「立即同步」。有效清单会直接出现在复盘台，新知识和批注要先在收件箱确认。浏览器没有「选择资料夹」时，可以手动导入文件，步骤与上面的示例相同。

<details>
<summary><strong>给助手的五份操作说明</strong></summary>

| 想做的事 | 对应 Skill |
| --- | --- |
| 从整段对话提取原稿、亮点和错因，缺少关键信息时集中追问 | [cet6-capture](.agents/skills/cet6-capture/SKILL.md) |
| 转换文件、检查重复、预览追加项 | [cet6-import](.agents/skills/cet6-import/SKILL.md) |
| 查找资料、梳理关联、准备备份与分享 | [cet6-library](.agents/skills/cet6-library/SKILL.md) |
| 读取复盘结果，按自己的要求生成清单 | [cet6-review](.agents/skills/cet6-review/SKILL.md) |
| 调整字体、布局或操作习惯 | [cet6-customize](.agents/skills/cet6-customize/SKILL.md) |

接入其他工具时请看 [Agent 文件规范](AGENT-API.md) 和[个人资料夹说明](FOLDER.md)。

</details>

## 备份和分享

**换电脑或清理浏览器前，先做完整备份。** 未连接资料夹时，记录保存在当前浏览器里。网页不会自动上传或跨设备同步。

| 用途 | 从「资料库」进入 | 文件里有什么 |
| --- | --- | --- |
| 留给自己 | 个人资料夹 → 完整备份 | 知识、原稿、批改、感想、进度和计划，含私人资料 |
| 发给同学 | 专题与分享 → 勾选内容 → 预览分享包 | 题目、参考答案、搭配和可用的复盘点，去掉个人记录和批注 |

在新电脑上打开「个人资料夹 → 导入与恢复」，选择备份并核对后确认。也可以[迁移整个资料夹](FOLDER.md)。分享前请再读一遍预览，确认题目和参考答案本身也适合公开。

## 试用完整示例库

[示例资料夹](examples/sample-library/) 含六个模块的 16 条虚构资料和两份清单，复盘历史为空。想查看实际的知识库结构，可以直接阅读里面的 Markdown 和 JSON。

要在网页体验整套资料，请使用一个**空白浏览器配置**，从「资料库 → 个人资料夹 → 导入与恢复」选择示例的 `library.json`。确认恢复会替换当前资料。也可以把整个示例目录复制到项目外再连接。已有笔记时，用上面的两文件方式更方便。

## 旧版升级

保留一份旧程序和自己的原始笔记。把新版完整解压到原程序位置，用原来的浏览器打开**原路径下的 `index.html`**。首次检测到旧数据时，网页会保留升级前快照，再检查题库、收藏、进度和排期。旧版没有记录的学习经历会保持空白。

如果打开后看不到原来的资料，先检查浏览器和文件路径，保留原浏览器数据。需要回退时，先下载当前完整备份，再到「资料库 → 个人资料夹 → 查看升级前快照」核对并恢复，按[更新说明](CHANGELOG.md)换回[旧版程序](https://github.com/zzzzhhzzz/cet6-study-room/archive/ba55a53e265e88ce5aff50ea385a77afc496aff3.zip)。

<details>
<summary><strong>开发与测试</strong></summary>

网页使用原生 HTML、CSS 和 JavaScript。内置内容在 `content/` 下。用 Node.js 运行 `node --test tests/*.cjs .agents/skills/cet6-import/scripts/check.test.cjs`。安装 Playwright 和浏览器后，可运行 `node --test tests/*.browser.js` 验证离线交互。

</details>

---

代码与自编练习使用 [MIT 许可](LICENSE)。燕子插图由 AI 辅助生成。字体子集保留 [霞鹜文楷](assets/wen-OFL.txt) 和 [Libre Bodoni](assets/librebodoni-OFL.txt) 的原始许可。
