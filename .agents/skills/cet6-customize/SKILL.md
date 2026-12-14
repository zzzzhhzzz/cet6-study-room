---
name: cet6-customize
description: 为六级自习室解释、预览或修改本地网页的字体、字号、配色、布局、燕子羽毛和快捷键。用于改变显示和操作方式。导入练习或整理内容用 cet6-import。
---

# 调整六级自习室的界面和操作

## 确认目标与交付方式

- 用户问“怎么改”时，给文件、定位词和最小改法。只要效果图或预览时，用临时副本。要求实际修改时，检查目标副本已有改动，再编辑并验证。下载解压的文件夹无需 Git 或构建工具。
- 优先使用指定目录，其次看当前工作区。核对同一目录下的 `index.html`、`style.css`、`app.js`、`content/words.js`。技能随项目分发时，从技能真实目录向上三级能找到项目。全局安装的技能可能指向另一份副本，不能据此推断用户打开了哪一份。
- 只有说明文件、找不到项目或多份副本难以区分时，先提供可用的改法。需要实际编辑时，请对方指出正在使用的文件夹。不要新建一个同名网页代替原项目。
- 区分页面、元素、设备和语言。用户只改手机翻译原文时，保留桌面、作文、英文和导航。修改本地界面不涉及浏览器数据、内置题库或公开发布。

## 定位影响范围

在目标版本中搜索下列定位词，再找同名覆盖和媒体查询。

| 目标 | 文件与定位词 |
| --- | --- |
| 导航、按钮、页脚 | `style.css` 的 `body,button,select,input,textarea`、`.bar`、`.tabs`、`.actions`、`footer button` |
| 复盘台、专注模式和单词进度 | `review.js`、`review.css` 的 `.review-desk`、`.focus-mode`、`.scrub`。默认释义在单词页切换，内置排期在复盘台的「复习计划」调整或暂停。用户想组复盘清单时交给 `cet6-review` |
| 个人资料夹、清单、专题与记录 | `workspace.js` 和 `library.css`。做预览时只连接新的测试目录。仅改样式无需改动 `folder.js`、`vault.js` 或学习资料 |
| 拾羽 | `game.js`、`game.css` 的 `.fg`，一局最多五条。用虚构笔记验证，避免写入个人进度 |
| 中文正文 | 闪卡释义 `.meaning`、例句译文 `.cn`、翻译与作文共用 `.source`、长句 `.source.small`、提示 `.note`、解析 `.explain` |
| 英文、音标、混排 | `--italic`、`.word`、`.english`、`.article p,.passage`、`.pronounce` |
| 纸张与配色 | `:root` 中的 `--paper`、`--ink`、`--blue`、`--red`，纸张颗粒来自 `body::after` |
| 燕子与羽毛 | `app.js` 的 `positions` 每项为横向百分比、纵向百分比、角度、可用宽度百分比。`flight` 用于首页与闪卡，`dive` 用于翻译与材料回看，`pencil` 用于写作。文字查 `.feather em` 和 `.feather span` |
| 练习与翻页 | `toolbar()` 控制模式和筛选，`buildDeck()` 组题，`showRow()` 初始化显示，`step()` 翻页，`lessonPairs()` 和 `previousWords()` 取关联表达和回顾词 |
| 快捷键和提示 | 同时查看 `keydown`、`action()`、`shortcutHints()`、`.shortcuts` 与 `.shortcuts kbd`。改键后同步 README 的快捷键表 |

## 只在相关时处理字体

- 界面用 `Wen`，常规中文正文由 `--hand` 优先选择 `TextKai`。桌面宽度达到 981px 时，部分大字另用 `LightKai`。改全局变量也会影响羽毛和标签。仅改正文时，优先限定页面、选择器和样式生效的宽度。
- 例如，手机翻译原文在 `@media(max-width:760px)` 内分别定位 `.sentences .source` 与 `.sentences .source.small`。当前 `translation()` 在 `zh.length > 26` 时加上 `small`。直接改 `.source.small,.prompt` 还会改变作文和提示。只改作文时限定 `.writing .source`。
- 换字体时保留授权说明，在 `assets/` 中放可离线使用的字体，以相对路径声明 `@font-face` 并核对字重。保留系统回退字体，内置字形无法覆盖所有导入笔记。
- 检查内置汉字覆盖可运行 `python3 .agents/skills/cet6-customize/scripts/check_fonts.py`。外部副本用 `--project "目标目录"`，候选字体用 `--font "字体路径"`。脚本使用 fontTools 和 Brotli，日常练习和一般字号调整不依赖它们。缺少依赖时说明未做字形检查。

## 验证与交付

- 用隔离的浏览器环境打开目标副本的 `index.html#words`、`#translation` 或 `#writing` 等相关页面。等待字体和图片加载。比较桌面与手机，覆盖长短文本、右下角提示、底部导航和共用样式的相邻页面。检查 `fit()` 自动缩小后的羽毛和大单词。
- 改键时对比按钮与按键效果，检查输入框、下拉框、弹窗及中文输入法组合期间不会误触。若练习逻辑有改动且有 Node.js，执行 `node --test tests/*.cjs`。
- 交付改动位置、打开方式、已验证和未验证的范围。预览或截图只用虚构示例和干净的浏览器环境，不清除用户记录。不要把临时预览当作已修改的原件。
