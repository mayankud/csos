import { h, s } from './dom.js';
import { day, plural, oneDecimal } from './format.js';

const WEEK = 7 * 24 * 3_600_000;
const RECENT = 4;

// Jobs per week, oldest first. The last bar is the seven days up to now.
export function weeklyJobs(account, now, weeks) {
  const counts = Array.from({ length: weeks }, (_, i) => ({ from: now - (weeks - i) * WEEK, jobs: 0 }));
  for (const job of account.jobs) {
    const index = weeks - 1 - Math.floor((now - job.createdAt) / WEEK);
    if (counts[index]) counts[index].jobs += 1;
  }
  return counts;
}

// The small bars in each row. Decorative, because the same facts are written next to them.
export function strip(weeks) {
  const top = Math.max(...weeks.map((week) => week.jobs), 3);
  return s('svg', { class: 'strip', viewBox: '0 0 156 30', width: 156, height: 30, 'aria-hidden': 'true' },
    weeks.map((week, i) => {
      const height = Math.max(1, (week.jobs / top) * 29);
      return s('rect', { class: i >= weeks.length - RECENT ? 'bar bar-recent' : 'bar', x: i * 6, y: 30 - height, width: 5, height });
    }));
}

// Redraws a chart at the width it is given, so labels stay the same size on every screen.
export function fitted(draw, className) {
  const box = h('div', { class: `fitted ${className}` });
  let width = 0;
  new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (next === width || next === 0) return;
    width = next;
    box.replaceChildren(draw(width));
  }).observe(box);
  return box;
}

export function orderChart(weeks, usualPerWeek, name, width) {
  const [height, left, bottom, topPad] = [170, 26, 24, 12];
  const top = Math.max(...weeks.map((week) => week.jobs), Math.ceil(usualPerWeek), 4);
  const y = (jobs) => topPad + (1 - jobs / top) * (height - bottom - topPad);
  const step = (width - left) / weeks.length;
  const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' });
  const recent = weeks.slice(-RECENT).reduce((sum, week) => sum + week.jobs, 0);

  const months = [];
  weeks.forEach((week, i) => {
    const label = month.format(week.from);
    const last = months.at(-1);
    if (label !== last?.label && (!last || i - last.i >= 3) && i < weeks.length - 2) months.push({ label, i });
  });

  return s('svg', {
    class: 'chart', viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': `Jobs per week from ${name}. ${plural(recent, 'job')} in the last 4 weeks. The usual level is ${oneDecimal(usualPerWeek)} a week.`,
  },
  [0, Math.round(top / 2), top].map((tick) => [
    s('line', { class: 'grid', x1: left, x2: width, y1: y(tick), y2: y(tick) }),
    s('text', { class: 'tick', x: left - 7, y: y(tick) + 4, 'text-anchor': 'end' }, String(tick)),
  ]),
  weeks.map((week, i) => s('rect', {
    class: i >= weeks.length - RECENT ? 'bar bar-recent' : 'bar',
    x: left + i * step + 1.5, width: step - 3, y: y(week.jobs), height: y(0) - y(week.jobs),
  }, s('title', {}, `Week from ${day(week.from)}: ${plural(week.jobs, 'job')}`))),
  usualPerWeek > 0 && s('line', { class: 'usual', x1: left, x2: width, y1: y(usualPerWeek), y2: y(usualPerWeek) }),
  months.map(({ label, i }) => s('text', { class: 'tick', x: left + i * step, y: height - 6 }, label)));
}

// Problems caught and false alarms as one rule moves and the others stay put.
export function tradeoffChart(points, current, show, width) {
  const [height, left, right, bottom, topPad] = [230, 26, 96, 28, 14];
  const top = Math.max(...points.map((point) => Math.max(point.caught, point.falseAlarms)), 4);
  const x = (i) => left + (i / (points.length - 1)) * (width - left - right);
  const y = (count) => topPad + (1 - count / top) * (height - bottom - topPad);
  const line = (key) => points.map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(point[key]).toFixed(1)}`).join(' ');
  const now = points.findIndex((point) => point.value === current);
  const end = points.at(-1);
  // Label the first, the last and the chosen setting, then any others that have room.
  const room = Math.ceil(44 / ((width - left - right) / (points.length - 1)));
  const labelled = [now, 0, points.length - 1].filter((i) => i >= 0);
  points.forEach((_, i) => { if (labelled.every((other) => Math.abs(other - i) >= room)) labelled.push(i); });
  // Keep the two labels apart when the lines finish close together.
  const caughtLabel = y(end.caught);
  const alarmLabel = Math.abs(y(end.falseAlarms) - caughtLabel) < 18 ? caughtLabel + 18 : y(end.falseAlarms);

  return s('svg', {
    class: 'chart', viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': `At ${show(current)}: ${points[now]?.caught} problems caught and ${plural(points[now]?.falseAlarms, 'false alarm')}. The full numbers are in the table below.`,
  },
  [0, Math.round(top / 2), top].map((tick) => [
    s('line', { class: 'grid', x1: left, x2: width - right, y1: y(tick), y2: y(tick) }),
    s('text', { class: 'tick', x: left - 7, y: y(tick) + 4, 'text-anchor': 'end' }, String(tick)),
  ]),
  now >= 0 && s('line', { class: 'marker', x1: x(now), x2: x(now), y1: topPad, y2: y(0) }),
  s('path', { class: 'line-caught', d: line('caught') }),
  s('path', { class: 'line-alarms', d: line('falseAlarms') }),
  points.map((point, i) => [
    s('circle', { class: 'dot-caught', cx: x(i), cy: y(point.caught), r: i === now ? 5 : 3 }, s('title', {}, `${show(point.value)}: ${point.caught} caught`)),
    s('rect', { class: 'dot-alarms', x: x(i) - (i === now ? 4.5 : 2.5), y: y(point.falseAlarms) - (i === now ? 4.5 : 2.5), width: i === now ? 9 : 5, height: i === now ? 9 : 5 }, s('title', {}, `${show(point.value)}: ${plural(point.falseAlarms, 'false alarm')}`)),
  ]),
  s('text', { class: 'label-caught', x: width - right + 10, y: caughtLabel + 4 }, 'Caught'),
  s('text', { class: 'label-alarms', x: width - right + 10, y: alarmLabel + 4 }, 'False alarms'),
  labelled.filter((i, at) => labelled.slice(0, at).every((other) => Math.abs(other - i) >= room)).map((i) =>
    s('text', { class: i === now ? 'tick tick-now' : 'tick', x: x(i), y: height - 8, 'text-anchor': 'middle' }, show(points[i].value))));
}
