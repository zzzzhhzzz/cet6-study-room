<p align="center">
  <a href="https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip"><img src="docs/cover.png" width="100%" alt="六级自习室 · CET-6 离线练习手册"></a>
</p>

<h1 align="center">六级自习室</h1>
<p align="center"><strong>没记住的词会飞到作文旁边。改过的翻译，可以遮住答案再练一遍。</strong></p>
<p align="center">一款可以离线使用的英语六级复习工具。自带六类练习，也能导入自己的笔记和批改记录。</p>

<p align="center">
  <strong><a href="https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip">下载离线版 ZIP ↓</a></strong>
  · <a href="#把一次批改变成下一次练习">翻译批改样例</a>
  · <a href="IMPORT.md">导入指南</a>
</p>

## 第一次打开

1. **[下载 ZIP](https://github.com/zzzzhhzzz/cet6-study-room/archive/refs/heads/main.zip) 并完整解压。** 在电脑上双击文件夹里的 `index.html`，用浏览器打开。无需安装、注册或配置 AI。
2. **点「开始背词」。** 第一张是 *diesel*（柴油）。试着点「不熟」，它会进入「不熟词表」，页面自动翻到下一个词。
3. **点底部「写作」。** 刚才的 *diesel* 已经写在燕子的羽毛上了。点一下就能回到那张词卡。以后想集中复习，在单词页把「全部单词」切换成「不熟词表」。

<p align="center">
  <a href="docs/words.png"><img src="docs/words.png" width="49%" alt="单词闪卡，diesel 下方有不熟按钮"></a>
  <a href="docs/writing.png"><img src="docs/writing.png" width="49%" alt="写作练习，刚标为不熟的 diesel 出现在第一片羽毛上"></a>
</p>
<p align="center"><em>单词页可以点羽毛回看同组的词。写作页会优先展示最近标记的最多 5 个不熟词。</em></p>

## 把一次批改变成下一次练习

> 近年来，越来越多的城市把废弃工厂改造成公共空间。
>
> In recent years, more and more cities have turned abandoned factories ______ public spaces.
>
> 空格里填 *to* 还是 *into*？

假设你上次填了 *to*，老师帮你改成了 **into**，还夸你用了 *have turned* 来呼应 *In recent years*。下次复习时，你既能练 **turn A into B** 这个搭配，也能回顾自己写得好的地方。

**用下载包里的[批改样例](examples/translation-review.md)试一遍**，不用准备自己的材料。

1. 点「资料库 → 导入 Markdown → 选择文件」，在解压后的 `examples` 文件夹里选 `translation-review.md`。
2. 首次预览应显示 **2 条**，分别是翻译「城市更新」和单词「旧厂房改造」。点「确认导入」，再点「城市更新」。
3. 切到「整句自测」试译。卡住时点一片羽毛，只看一个搭配。写完点「显示译文」。点「常见错误」可以对照原译、亮点和修改理由。
4. 下次从「资料库 → 我的导入」回到这组题。点「旧厂房改造」还能单独练 *a growing number of*。

[![样例导入后的翻译页，左侧对照原译、讲评和参考译文，右侧有四组英汉搭配](docs/review.png)](docs/review.png)

### 换成自己的材料

**有一份生词表**，点「资料库 → 导入 Markdown → 直接粘贴」。复制下面三行，保留行首的短横线和空格，点「预览内容」。第一次会看到 3 条，核对后点「确认导入」。

```markdown
- keep pace with：跟上……的步伐
- set aside：留出，拨出
- fall short of：未达到
```

**刚让 AI 改完翻译**，把下面这段话发到同一个对话里。换了对话时，附上去掉个人信息的原题、作答和批改。

```text
请把刚才的翻译批改整理成一个可下载的 .md 文件，只放练习。
在「## 翻译」下写 Markdown 表格，表头为「主题 | 中文 | 英文 | 搭配 | 提示」。
每句一行。中文填原题，英文填确认过的参考译文。
提示里保留【原译】【亮点】【改进】【补充】，没有的略过。
搭配写成「英文=中文；英文=中文」，最多 4 组。
每句合计不超过 10 条短语，不凑数。多出的放在「## 单词」下，
用「单词 | 释义 | 分组」表格，分组写同一主题。不要加代码围栏。
```

拿到文件后，和上面的样例一样导入。也可以把[完整整理说明](.agents/skills/cet6-capture/SKILL.md)交给 AI 助手。网页本身不会读取聊天记录，也不会自动批改试译。

**已有作文、阅读题或听力题**，可以复制一份下载包里的 [六模块模板](examples/import-template.md)，把对应部分换成自己的内容。模板共有 14 条示例，具体写法见 [导入指南](IMPORT.md) 和 [预览截图](docs/import.png)。

## 每一页可以怎么练

| 想练什么 | 内置内容 | 可以这样用 |
| --- | --- | --- |
| 单词 | 2,782 个词条，其中 60 个附音标和双语例句 | 乱序背词，或选「例句精读」放进句子里记 |
| [翻译](docs/translation.png) | 8 个主题，42 句，168 组搭配 | 在「词汇自测」里填空，再到「整句自测」试译 |
| 写作 | 4 篇三段式范文 | 隐藏英文，按开头、主体、结尾复述，再对照整篇 |
| 阅读 | 9 道原创题 | 做完看中文解析，点羽毛查文中搭配 |
| 真题 | 9 道原创模拟题 | 另有「打开本机真题」入口，可查看自己已有的 PDF |
| 听力 | 9 道原创题 | 先听再选，最后点「显示原文」核对 |

<details>
<summary><strong>快捷键</strong>　每页右下角也有提示</summary>

| 按键 | 操作 |
| --- | --- |
| <kbd>Enter</kbd> | 首页开始背词或继续学习 |
| <kbd>←</kbd> <kbd>→</kbd> | 上一条、下一条 |
| <kbd>空格</kbd> | 显示或隐藏释义、译文、范文英文，听力页播放或停止 |
| <kbd>M</kbd> | 单词页标记「不熟」，翻译页收藏当前句 |
| <kbd>K</kbd> | 单词页标记「会了」，写作分段练习标记「已背」 |
| <kbd>A</kbd> – <kbd>D</kbd> | 阅读、模拟、听力选答案 |
| <kbd>/</kbd> | 搜索词、主题或搭配 |

输入时或弹窗打开时，练习快捷键暂停。

</details>

## 换电脑后还能接着练吗？

**请保留自己的 `.md` 原文件。** 进度、收藏和导入内容只保存在当前浏览器里，不会自动同步。下次尽量用同一浏览器打开原位置的 `index.html`。换设备后可以重新导入练习，原来的学习进度不会一起转移。

<details>
<summary><strong>打不开、没声音、找不到导入的题？</strong></summary>

- **只有文字或页面空白**　先完整解压，保留 `index.html` 旁的文件和文件夹，再用浏览器打开。
- **单词或听力没声音**　朗读依赖设备上的本地英语语音，可在系统里安装英语语音。听力也可以直接看原文。
- **再次导入少了几条**　网页会跳过重复内容。只改分组或批注不会更新旧题，详见[重复规则](IMPORT.md#重复的内容怎么处理)。
- **想清除记录**　「最近学习 → 清除记录」清除进度和收藏等记录。「资料库 → 我的导入」可以移除导入分组和对应进度。网页不上传笔记，试译草稿和打开的 PDF 也不会被保存。

</details>

<details>
<summary><strong>想让 AI 助手帮忙整理资料或改界面？</strong></summary>

如果助手能读项目文件，让它打开解压后的整个文件夹，参考 [AGENTS.md](AGENTS.md) 选择操作说明。支持项目技能的助手也可以直接用下面的指令。

| 用途 | 可以直接说 |
| --- | --- |
| [从批改中提炼练习](.agents/skills/cet6-capture/SKILL.md) | `$cet6-capture 把这段翻译和老师的讲评做成复习文件，保留原译。` |
| [整理和检查资料](.agents/skills/cet6-import/SKILL.md) | `$cet6-import 把这份词表整理成可导入的文件，检查漏项和重复，只给我文件和检查结果。` |
| [调整本地界面](.agents/skills/cet6-customize/SKILL.md) | `$cet6-customize 把手机上翻译页的中文原文放大一成，其他地方保持原样。` |

</details>

<details>
<summary><strong>开发与许可</strong></summary>

网页使用原生 HTML、CSS 和 JavaScript。内置练习在 `content/`，导入格式由 `markdown.js` 解析，`imports.js` 管理浏览器里的导入记录。开发时可用 Node.js 运行 `node --test tests/*.cjs`。

代码及自编练习使用 [MIT 许可](LICENSE)。燕子插图由 AI 辅助生成。网页字体子集保留 [霞鹜文楷](assets/wen-OFL.txt) 与 [Libre Bodoni](assets/librebodoni-OFL.txt) 的原始许可。

</details>
