"""Build offline kits from a committed Git tree. Never package live study folders."""
import argparse
from copy import copy
from io import BytesIO
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
PREFIX = 'cet6-study-room/'
GUIDES = {
    '01-migration': ('旧资料和批改历史',
                     '依次导入「开始体验」中的两份 Markdown。第一份选今天开始，收藏这道翻译。第二份应预览为追加一条。'
                     '确认后仍只有一道翻译，旧批改、收藏和第一处排期保留，多出一处 have turned。再次导入会跳过。'
                     '在「资料库 → 个人资料夹」下载完整备份，再用另一份空白浏览器配置恢复，核对两版内容。'),
    '02-agent': ('自己的助手和复盘清单',
                 '先导入「开始体验」中的 Markdown，选择今天开始。到复盘台导入第二个文件的清单。'
                 '揭晓、对照、记一句感想，标记后打开「复盘记录」。完成两项后，今天还剩一个复盘点。'
                 '如需自动交接，先阅读 AGENTS.md 和 FOLDER.md，使用项目之外的个人资料夹。'),
    '03-modules': ('用一份清单回顾六个模块',
                   '先导入「开始体验」中的 Markdown，再从复盘台导入第二个文件。清单中依次是翻译、单词、作文、阅读、真题和听力。'
                   '逐条回忆并对照，听力可以重听或打开原文。复盘结束后，在「资料库 → 专题与分享」选择一个主题，预览将要分享的内容。')
}


def exercises(source):
    text = source.read(PREFIX + 'examples/knowledge-v2.md').decode('utf-8')
    table = text[text.index('## 翻译'):].strip().splitlines()
    assert len(table) >= 5 and all('urban-reuse' in line for line in table[-2:])
    yield '01-migration', {
        '01-第一次批改.md': '\n'.join(table[:-1]) + '\n',
        '02-第二次批改.md': '\n'.join(table[:-2] + [table[-1]]) + '\n'
    }
    yield '02-agent', {
        '01-词卡和翻译.md': text,
        '02-复盘清单.json': source.read(PREFIX + 'examples/agent-plan.json')
    }
    demo = PREFIX + 'examples/sample-library/'
    parts = [source.read(demo + 'knowledge/' + page + '.md').decode('utf-8')
             for page in ('words', 'translation', 'writing', 'reading', 'exam', 'listening')]
    plan = json.loads(source.read(demo + 'plans/lists.json'))['plans'][1]
    # The additional point ID is unique to a full restore, never copy it to a new import.
    plan['items'] = [item for item in plan['items'] if 'pointId' not in item]
    plan['id'] = 'mixed-six'
    yield '03-modules', {
        '01-六模块.md': '\n\n'.join(parts),
        '02-六模块清单.json': json.dumps(plan, ensure_ascii=False, indent=2) + '\n'
    }


def build(out):
    out.mkdir(parents=True, exist_ok=True)
    full = subprocess.check_output(['git', 'archive', '--format=zip', '--prefix=' + PREFIX, 'HEAD'], cwd=ROOT)
    with (out / 'cet6-study-room.zip').open('xb') as f:
        f.write(full)
    with ZipFile(BytesIO(full)) as source:
        for key, files in exercises(source):
            title, steps = GUIDES[key]
            files['README.md'] = (
                '# 六级自习室 2.0 · ' + title + '\n\n'
                '完整解压，双击 index.html。在空白浏览器环境体验，避免和自己的笔记混在一起。'
                '这是完整的 2.0 离线程序，省去了截图和开发测试。三个分阶段体验包任选，不需要依次安装。\n\n'
                + steps + '\n\n[更新和回退](CHANGELOG.md) · [导入格式](IMPORT.md) · [助手入口](AGENTS.md)\n')
            with ZipFile(out / ('cet6-' + key + '.zip'), 'x', ZIP_DEFLATED) as kit:
                for name in source.namelist():
                    local = name[len(PREFIX):]
                    if local == 'README.md' or local.startswith(('docs/', 'tests/', 'scripts/')):
                        continue
                    kit.writestr(copy(source.getinfo(name)), source.read(name))
                for filename, body in files.items():
                    path = 'README.md' if filename == 'README.md' else '开始体验/' + filename
                    info = ZipInfo(PREFIX + path, source.getinfo(PREFIX + 'index.html').date_time)
                    kit.writestr(info, body, compress_type=ZIP_DEFLATED)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description='从当前提交生成完整版和三个分阶段体验包。使用新的输出目录。')
    cli.add_argument('output', type=Path)
    build(cli.parse_args().output)
