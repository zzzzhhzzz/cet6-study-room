---
name: cet6-customize
description: 调整六级自习室（cet6-study-room）的显示与操作设置。用于换字体、调字号和间距、改配色和手机布局、移动燕子或羽毛文字、调整按键及右下角提示。适用于项目设置说明、效果预览和实际改动。
---

# 六级自习室 · 调整设置

优先使用用户指定的项目副本。否则先看当前工作区，再按本技能真实目录向上三级找项目根目录。用 `index.html`、`style.css`、`app.js` 和 `content/words.js` 核对。全局安装可能是符号链接，先解析链接再向上找。不要在无关工作区直接创建同名文件。

这是离线静态网页。用户问“怎么改”时，给出文件、定位词和最小改法。用户要“帮我改”时，查看现有改动，按请求修改并验证。只要预览时，用临时副本。不要把指定页面的调整扩大到其他模块。

## 从效果定位代码

先查当前文件中的同名规则和媒体查询。下表为项目现有结构。

| 想调的部分 | 优先查看 |
| --- | --- |
| 导航、按钮、页脚 | `style.css` 的 `Wen`、`body,button,select,input,textarea`、`.bar`、`.tabs`、`.actions`、`footer a`。字号有独立覆盖 |
| 中文正文 | 闪卡释义 `.meaning`，例句译文 `.cn`，翻译和作文共用 `.source`，长句还会用 `.source.small`，提示与解析 `.note`、`.explain` |
| 中英文混排 | `--hand` 供常规中文使用，`--italic` 控制英文斜体。整篇范文和阅读短文另查 `.article p,.passage`，音标看 `.pronounce` |
| 纸色、蓝色、圈画 | `:root` 的 `--paper`、`--ink`、`--blue`、`--red`。纸张颗粒在 `body::after` |
| 羽毛排版 | `app.js` 的 `positions` 每项依次是横向百分比、纵向百分比、角度和可用宽度百分比。`flight` 为首页和闪卡，`dive` 为翻译与选择题，`pencil` 为写作。字体看 `.feather em` 和 `.feather span` |
| 练习与交互 | `toolbar()` 控制模式与筛选，`buildDeck()` 组题，`showRow()` 初始化答案显示状态，`step()` 翻页，`previousWords()` 取回顾词 |
| 快捷键 | 一起检查 `keydown`、`action()`、`shortcutHints()` 和 README 的快捷键表。提示外观由 `.shortcuts`、`.shortcuts kbd` 控制，位置在“听力”上方 |

## 换字体和调大小

- 当前界面用文楷 Medium，常规正文用 `TextKai`。宽度达到 981px 后，部分大字另选 `LightKai`。只改 `--hand` 会漏掉桌面大字，也会影响羽毛、标签和快捷键。仅替换正文时，给目标选择器设置 `font-family`，保留英文、音标和导航原来的字体。
- 只放大手机闪卡的中文例句时，定位 `@media(max-width:760px)` 里的 `.cn`。避免用全局根字号做局部调整。
- 只改翻译原文时，可新增 `.sentences .source` 和 `.sentences .source.small` 两条限定规则，手机样式也要按需覆盖。现有 `.source.small,.prompt` 同时影响作文和提示。当前 `translation()` 在 `zh.length > 26` 时加上 `small`。只改作文时用 `.writing .source` 限定。
- 自带字体放在 `assets/`，用相对路径声明 `@font-face`，字重与样式要匹配。替换时保留适用的授权文本和中文回退字体。优先用能离线加载的字体。新增汉字可能不在现有字体子集中，导入的任意笔记还需要系统字体兜底。
- 在项目根目录可运行 `python3 .agents/skills/cet6-customize/scripts/check_fonts.py` 检查内置汉字覆盖。加 `--font 新字体路径` 可检查候选中文字体。脚本使用 fontTools 和 Brotli，页面运行无需这两个包。缺字时检查浏览器实际回退，按需要补字或重建子集。

## 确认改动

- 修改视觉时，从隔离副本或独立本机端口打开相关页面，例如 `index.html#words`、`#translation`、`#writing`，等字体和图片加载后对比桌面和手机。检查长词、长句、右下角提示和底部导航。羽毛和大单词由 `fit()` 自动缩小，避免只在浏览器里修改临时行内样式。
- 修改按键时，实测对应按键和按钮结果一致，输入框、下拉框、弹窗和中文输入法组合期间不会误触。涉及练习逻辑时运行 `node --test tests/*.cjs`。不要靠清空用户的浏览器记录来重置测试。
- 说明改了哪一层、如何查看。对外截图用干净的内置示例。仅在用户要求更新公开项目时同步发布，避免夹带本机路径、个人笔记或浏览器数据。
