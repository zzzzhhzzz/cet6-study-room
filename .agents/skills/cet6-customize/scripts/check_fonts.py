"""Report missing Han glyphs for bundled CET-6 text without reading user imports."""
import argparse
from pathlib import Path
import re
import sys


def is_project(folder):
    return all((folder / name).is_file() for name in
               ("index.html", "style.css", "app.js", "content/words.js"))


def find_project():
    for start in (Path.cwd(), Path(__file__).resolve().parent):
        for folder in (start, *start.parents):
            if is_project(folder):
                return folder
    return None


def main():
    cli = argparse.ArgumentParser(description="检查六级自习室内置中文所需的汉字，仅读取文件。")
    cli.add_argument("--project", type=Path, help="指定六级自习室项目根目录")
    cli.add_argument("--font", type=Path, action="append", help="候选中文字体，可多次指定")
    args = cli.parse_args()
    root = args.project or find_project()
    if not root or not is_project(root):
        cli.error("找不到项目，请用 --project 指定六级自习室目录。")
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        cli.error("当前 Python 缺少 fontTools，读取 WOFF2 还需 Brotli。")

    sources = ["index.html", "style.css", "library.css", "review.css", "game.css",
               "app.js", "review.js", "game.js", "vault.js", "workspace.js", "folder.js",
               "imports.js", "markdown.js", "schedule.js", "content/words.js",
               "content/sentences.js", "content/drills.js", "examples/import-template.md",
               "examples/knowledge-v2.md", "examples/translation-review.md", "examples/agent-plan.json"]
    han = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af]")
    chars = set()
    for name in sources:
        file = root / name
        if file.is_file():
            chars.update(han.findall(file.read_text(encoding="utf-8")))
    fonts = args.font or [root / "assets" / name for name in
                          ("wen.woff2", "wen-text.woff2", "wen-light.woff2")]
    print(f"内置文本共需 {len(chars)} 个不同汉字，不含本机导入内容。")
    status = 0
    for file in fonts:
        try:
            with TTFont(file, lazy=True) as font:
                cmap = font.getBestCmap() or {}
                missing = sorted(c for c in chars if ord(c) not in cmap)
        except Exception as error:
            print(f"{file.name} 无法读取，请检查文件和字体依赖（{type(error).__name__}）。", file=sys.stderr)
            status = 2
            continue
        sample = "　" + "".join(missing[:24]) if missing else ""
        print(f"{file.name} 缺少 {len(missing)} 个汉字{sample}")
        if missing:
            status = max(status, 1)
    return status


if __name__ == "__main__":
    sys.exit(main())
