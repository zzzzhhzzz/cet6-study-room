const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {window: {}};
vm.runInNewContext(fs.readFileSync(require.resolve('../schedule.js'), 'utf8'), context);
const {today, valid, add, seed, grade, clean} = context.window.studySchedule;

test('用本地日期安排，支持闰日、跨月、跨年和夏令时的自然日加减', () => {
  assert.equal(today(new Date(2026, 0, 2, 0, 5)), '2026-01-02');
  assert.equal(today(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
  assert.equal(add('2024-02-28', 1), '2024-02-29');
  assert.equal(add('2025-03-01', -1), '2025-02-28');
  assert.equal(add('2025-12-31', 1), '2026-01-01');
  assert.equal(add('2026-11-01', 1), '2026-11-02');
  for (const item of ['2026-02-29', '2026-13-12', '2026-1-1', '2026-12-01Z', null, 123]) {
    assert.equal(valid(item), false);
  }
  assert.throws(() => add('2026-02-30', 1));
});

test('导入可选今天或明天，第一次直接回忆的条目从明天开始', () => {
  const day = '2026-06-01';
  assert.deepEqual({...seed(day)}, {due: '2026-06-02', step: 0});
  assert.deepEqual({...seed(day, 'today')}, {due: day, step: 0});
  assert.deepEqual({...grade(null, true, day)}, {due: '2026-06-02', step: 0, last: day, ok: true});
});

test('每种节奏按实际复盘日递增间隔，达到最高档后保持该间隔', () => {
  for (const [pace, days] of [
    ['normal', [1, 2, 4, 7, 15, 30, 30]],
    ['fast', [1, 1, 2, 3, 5, 7, 7]],
    ['slow', [1, 3, 7, 14, 30, 60, 60]]
  ]) {
    let day = '2026-02-25', current = seed(day);
    for (const [i, gap] of days.entries()) {
      assert.equal(current.due, add(day, gap));
      assert.equal(current.step, Math.min(i, 5));
      day = add(current.due, i === 2 ? 3 : 0);
      current = grade(Object.freeze(current), true, day, pace);
    }
  }
});

test('提前回顾或同日重玩不会推迟到期日，忘记时重排到明天', () => {
  const a = Object.freeze({due: '2026-12-02', step: 4});
  const early = grade(a, true, '2026-12-01');
  assert.deepEqual({...early}, {...a, last: '2026-12-01', ok: true});
  const later = grade(early, true, a.due);
  assert.equal(later.due, '2027-01-01');
  assert.deepEqual(grade(later, true, a.due), later);
  const missed = grade(later, false, a.due);
  assert.deepEqual({...missed}, {due: '2026-12-03', step: 0, last: a.due, ok: false});
  assert.deepEqual({...grade(missed, true, a.due)}, {...missed, ok: true});
});

test('重载保留已知材料的有效进度，忽略移除材料、异常字段和危险键', () => {
  const ok = seed('2026-12-01');
  const scored = grade(ok, true, ok.due);
  const input = {
    w: {...ok, extra: 'ignored'}, t: scored, removed: ok, ['__proto__']: ok,
    invalid: {...ok, due: '2026-02-29'}, fractional: {...ok, step: 1.5},
    tooHigh: {...ok, step: 6}, partial: {...ok, last: '2026-12-01'},
    badType: {...scored, ok: 'true'}, empty: null
  };
  const out = clean(JSON.parse(JSON.stringify(input)), k => k !== 'removed');
  assert.equal(Object.getPrototypeOf(out), null);
  assert.deepEqual({...out}, {w: ok, t: scored});
  assert.deepEqual(Object.keys(clean(null, () => true)), []);
  assert.deepEqual(Object.keys(clean([ok], () => true)), []);
});
