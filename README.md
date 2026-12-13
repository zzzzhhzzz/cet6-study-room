<p align="center">
  <a href="https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip"><img src="docs/cover.png" width="100%" alt="六级自习室 · CET-6 — 把 Markdown 笔记变成离线练习"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip">下载离线版 ↓</a></strong>
  　·　<a href="examples/import-template.md">六模块模板</a>
  　·　<a href="IMPORT.md">导入指南</a>
  　·　<a href="#快捷键">快捷键</a>
</p>

<p align="center">解压整个文件夹，双击 <code>index.html</code> 即可开始。无需安装、注册或联网。</p>

## 刚背过的词，留在燕子的羽毛上

每片羽毛写着一个词和它的中文释义。点一下就能回看。按 <kbd>M</kbd> 把没记住的词放进不熟词表，练写作时，燕子会把它们带到你的范文旁边。

[![单词闪卡 · diesel 和前五个词的英汉对照](docs/words.png)](docs/words.png)

<p align="center">
  <a href="docs/translation.png"><img src="docs/translation.png" width="49%" alt="翻译练习 · 本句搭配与整句自测"></a>
  <a href="docs/writing.png"><img src="docs/writing.png" width="49%" alt="作文练习 · 从开头立论到整篇范文"></a>
</p>
<p align="center"><em>翻译时看本句搭配，写作时回顾不熟的词。点击图片可放大。</em></p>

## 拿自己的笔记练一轮

在 **资料库 → 导入 Markdown → 直接粘贴** 里试试这三行。也可以拖入 `.md` 文件。

```markdown
- seedling：幼苗
- pollinator：传粉者
- runoff：地表径流
```

预览时可以逐条核对。确认后，点「我的导入」里的分组开始练习。[六模块示例](examples/import-template.md) 包含 14 条练习，从一组花园词汇到一段志愿活动听力。更多写法见 [Markdown 格式说明](IMPORT.md)。

<details>
<summary><strong>看看导入预览</strong></summary>

![导入预览 · 六个分组，共 14 条](docs/import.png)

</details>

## 自带哪些练习

| 模块 | 内容 | 练法 |
| --- | --- | --- |
| 单词 | 2,782 个词条，60 个配音标和双语例句 | 顺序背、乱序背，或单独练不熟词 |
| 翻译 | 8 个主题、42 句、168 组搭配 | 遮住搭配填词，或写完整句再对照 |
| 写作 | 4 篇三段式范文 | 分段背诵，切换到整篇检查衔接 |
| 阅读、真题、听力 | 每个模块 9 道原创模拟题，附中文解析 | 选答案看解析，也可在真题页打开自己的 PDF |

听力和单词朗读使用设备上的英语语音。若浏览器找不到可用语音，可先查看听力原文。

## 快捷键

每页右下角都有当前可用的按键提示。输入译文或搜索时，快捷键会暂停。

| 按键 | 操作 |
| --- | --- |
| <kbd>←</kbd> <kbd>→</kbd> | 上一条、下一条 |
| <kbd>空格</kbd> | 显示或隐藏释义、译文、范文英文，听力页播放或停止 |
| <kbd>M</kbd> | 单词页标记「不熟」，翻译页收藏当前句 |
| <kbd>K</kbd> | 单词页标记「会了」，写作分段练习标记「已背」 |
| <kbd>A</kbd> – <kbd>D</kbd> | 阅读、模拟、听力选答案 |
| <kbd>/</kbd> | 打开搜索 |
| <kbd>Enter</kbd> | 在首页开始或继续学习 |

<details>
<summary><strong>本机数据与隐私</strong></summary>

- 学习记录和导入条目都保存在当前浏览器。网页不上传文件，也没有统计脚本或在线字体请求。
- 「最近学习 → 清除记录」清除进度和收藏。「资料库 → 我的导入」可单独移除一组内容或清除全部导入。原始 Markdown 文件不会更改。
- 试译草稿和本机试卷不持久保存。换浏览器或清理站点数据前，请保留自己的 Markdown 文件。

</details>

## 用 Codex 整理练习和调整设置

用 Codex 打开项目根目录后，可以直接使用下面的技能。平时打开网页学习无需 Codex。

| 技能 | 可以这样说 |
| --- | --- |
| [提炼对话](.agents/skills/cet6-capture/SKILL.md) | `$cet6-capture 把刚才这道翻译的原译、亮点、改进和补充搭配整理成可导入的 Markdown。` |
| [调整设置](.agents/skills/cet6-customize/SKILL.md) | `$cet6-customize 把手机上的翻译原文放大一成，别动英文和导航。` |
| [导入资料](.agents/skills/cet6-import/SKILL.md) | `$cet6-import 把这份笔记整理成可导入的 Markdown，检查重复和漏项。` |

提炼对话时，每句最多收录 10 条短语。前 4 条放在翻译页的羽毛上，其余做成同题词卡。导入后，点「翻译 → 常见错误」可以对照原译和批改意见。

<details>
<summary><strong>开发与许可</strong></summary>

页面使用原生 HTML、CSS 和 JavaScript。内置资料在 `content/`，解析器在 `markdown.js`，本机导入库在 `imports.js`。用 Node.js 执行 `node --test tests/*.cjs` 可检查内容、解析和存储逻辑。

代码及自编练习使用 [MIT 许可](LICENSE)。燕子插图由 AI 辅助生成。网页字体子集保留 [霞鹜文楷](assets/wen-OFL.txt) 与 [Libre Bodoni](assets/librebodoni-OFL.txt) 的原始许可。

</details>
