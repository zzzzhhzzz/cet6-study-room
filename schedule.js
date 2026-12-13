'use strict';

// Dates are local calendar labels. Only use UTC when doing arithmetic on labels,
// so a change of timezone offset never shortens or lengthens a review interval.
window.studySchedule = (() => {
  const intervals = Object.freeze({
    normal: Object.freeze([1, 2, 4, 7, 15, 30]),
    fast: Object.freeze([1, 1, 2, 3, 5, 7]),
    slow: Object.freeze([1, 3, 7, 14, 30, 60])
  });

  function today(date = new Date()) {
    const two = n => String(n).padStart(2, '0');
    return [String(date.getFullYear()).padStart(4, '0'), two(date.getMonth() + 1), two(date.getDate())].join('-');
  }

  function valid(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
    const date = new Date(day + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
  }

  function add(day, days) {
    if (!valid(day) || !Number.isInteger(days)) throw new RangeError('请使用有效日期和整数天数。');
    const date = new Date(day + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function seed(day, when = 'tomorrow') {
    return {due: add(day, when === 'today' ? 0 : 1), step: 0};
  }

  function isRecord(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const {due, step, last, ok} = item;
    return valid(due) && Number.isInteger(step) && step >= 0 && step < intervals.normal.length &&
      ((last === undefined && ok === undefined) || (valid(last) && typeof ok === 'boolean'));
  }

  function grade(record, remembered, day, pace = 'normal') {
    const result = {last: day, ok: Boolean(remembered)};
    if (!remembered || !isRecord(record)) return {...seed(day), ...result};
    // Extra practice or a game replay must not skip a scheduled review.
    if (record.due > day || record.last === day) {
      return {due: record.due, step: record.step, ...result};
    }
    const gaps = Object.hasOwn(intervals, pace) ? intervals[pace] : intervals.normal;
    const step = Math.min(record.step + 1, gaps.length - 1);
    return {due: add(day, gaps[step]), step, ...result};
  }

  function clean(map, isKnownKey) {
    const out = Object.create(null);
    if (!map || typeof map !== 'object' || Array.isArray(map)) return out;
    for (const [key, item] of Object.entries(map)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) || !isKnownKey(key) || !isRecord(item)) continue;
      const {due, step, last, ok} = item;
      out[key] = last === undefined ? {due, step} : {due, step, last, ok};
    }
    return out;
  }

  return {today, valid, add, intervals, seed, grade, clean};
})();
