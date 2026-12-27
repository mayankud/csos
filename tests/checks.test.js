import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, orderLevel, DEFAULTS } from '../site/js/checks.js';
import { triage, levelFor, byPriority } from '../site/js/queue.js';
import { addWorkingHours } from '../site/js/clock.js';

const NOW = Date.parse('2026-11-12T15:00Z');
const DAY = 24 * 3_600_000;
const done = (daysAgo, service = 'Translation') => ({ id: `J${daysAgo}`, service, promised: 16, createdAt: NOW - daysAgo * DAY, deliveredAt: NOW - daysAgo * DAY + 1000, pauses: [] });
const open = (hours, more = {}) => ({ id: 'J1', service: 'Translation', promised: 16, createdAt: addWorkingHours(NOW, -hours), deliveredAt: null, pauses: [], ...more });
const every = (days, from, to) => { const jobs = []; for (let d = from; d >= to; d -= days) jobs.push(done(d)); return jobs; };
const account = (more = {}) => ({ id: 'c01', name: 'Test Customer', owner: 'Ines', since: NOW - 400 * DAY, jobs: every(3, 111, 1), questions: [], complaints: [], ...more });
const keys = (subject, settings) => check(subject, NOW, settings).map((reason) => reason.key);

test('a steady customer is left alone', () => {
  assert.deepEqual(keys(account()), []);
});

test('late work: listed only past the promise plus the grace period', () => {
  assert.deepEqual(keys(account({ jobs: [...every(3, 111, 1), open(16 + 8)] })), []);
  assert.deepEqual(keys(account({ jobs: [...every(3, 111, 1), open(16 + 8.5)] })), ['late']);
});

test('late work: time spent waiting for the customer is forgiven', () => {
  const job = open(30);
  job.pauses = [{ from: addWorkingHours(job.createdAt, 1), to: addWorkingHours(job.createdAt, 11), waitingFor: 'the source files' }];
  assert.deepEqual(keys(account({ jobs: [...every(3, 111, 1), job] })), []); // 20 hours with us, 4 over
});

test('no reply: a question asked this morning is fine, a day later it is not', () => {
  const question = (hours) => account({ questions: [{ topic: 'the glossary', askedAt: addWorkingHours(NOW, -hours), answeredAt: null }] });
  assert.deepEqual(keys(question(5)), []);
  assert.deepEqual(keys(question(9)), ['reply']);
  assert.equal(check(question(25), NOW)[0].serious, true);
});

test('stuck jobs: only open pauses longer than the limit', () => {
  const parked = (days) => account({ jobs: [...every(3, 111, 1), open(days * 8 + 1, { pauses: [{ from: addWorkingHours(NOW, -days * 8), to: null, waitingFor: 'the brand guide' }] })] });
  assert.deepEqual(keys(parked(3)), []);
  assert.deepEqual(keys(parked(3.5)), ['waiting']);
});

test('complaints: open ones are always listed, closed ones never', () => {
  const complaint = (closedAt) => account({ complaints: [{ topic: 'Subtitles out of sync', serious: false, openedAt: NOW - 5 * DAY, closedAt }] });
  assert.deepEqual(keys(complaint(null)), ['complaint']);
  assert.deepEqual(keys(complaint(NOW - DAY)), []);
});

test('ordering less: needs both a big share and a real number of jobs', () => {
  const halved = account({ jobs: [...every(3, 111, 29), ...every(6, 26, 2)] });
  assert.deepEqual(keys(halved), ['less']);
  const small = account({ jobs: [...every(14, 111, 29), done(10)] }); // 2 jobs a month down to 1
  assert.deepEqual(keys(small), []);
});

test('gone quiet replaces ordering less, because it is one cause', () => {
  const stopped = account({ jobs: every(3, 111, 25) });
  assert.deepEqual(keys(stopped), ['quiet']);
});

test('gone quiet is measured against the customer\'s own habit', () => {
  const rare = account({ jobs: every(24, 145, 25) }); // orders every 24 days, silent for 25
  assert.deepEqual(keys(rare), []);
});

test('new customers are not compared with a history they do not have', () => {
  const fresh = account({ since: NOW - 40 * DAY, jobs: [...every(2, 38, 20), done(4)] });
  assert.equal(orderLevel(fresh, NOW).enoughHistory, false);
  assert.ok(!keys(fresh).includes('less'));
});

test('what we owe the customer is listed before what we want from them', () => {
  const busy = account({
    jobs: [...every(3, 111, 29), done(10), open(16 + 10)],
    questions: [{ topic: 'the glossary', askedAt: addWorkingHours(NOW, -10), answeredAt: null }],
  });
  const [row] = triage({ now: NOW, accounts: [busy] });
  assert.deepEqual(row.reasons.map((reason) => reason.key), ['reply', 'late', 'less']);
  assert.equal(row.reasons.at(-1).serious, true); // even a serious drop waits its turn
  assert.match(row.step, /^Answer Test Customer about the glossary/);
});

test('levels: one serious reason or any three make it today', () => {
  const mild = { serious: false };
  assert.equal(levelFor([]), 'fine');
  assert.equal(levelFor([mild, mild]), 'week');
  assert.equal(levelFor([mild, mild, mild]), 'today');
  assert.equal(levelFor([{ serious: true }]), 'today');
});

test('order: level, then serious reasons, then all reasons, then size', () => {
  const row = (level, serious, mild, usual, name) => ({
    level, orders: { usual }, account: { name },
    reasons: [...Array(serious).fill({ serious: true }), ...Array(mild).fill({ serious: false })],
  });
  const expected = [row('today', 2, 0, 1, 'a'), row('today', 1, 1, 1, 'b'), row('today', 1, 0, 9, 'c'), row('today', 1, 0, 2, 'd'), row('week', 0, 2, 50, 'e'), row('fine', 0, 0, 99, 'f')];
  assert.deepEqual([...expected].reverse().sort(byPriority).map((item) => item.account.name), ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('default settings cannot be changed by accident', () => {
  assert.throws(() => { DEFAULTS.dropPct = 1; }, TypeError);
});
