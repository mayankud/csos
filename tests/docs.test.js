import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate } from '../site/js/generate.js';
import { score } from '../site/js/evaluate.js';
import { triage } from '../site/js/queue.js';
import { DEFAULTS } from '../site/js/checks.js';
import { report, HELD_BACK } from '../scripts/evaluate.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readme = read('README.md');
const decisions = read('docs/decisions.md');

test('every result table in the docs matches the evaluation', () => {
  const real = report();
  const quoted = `${readme}\n${decisions}`.split('\n').filter((line) => / of 17 \|/.test(line));
  assert.ok(quoted.length >= 10);
  for (const line of quoted) assert.ok(real.includes(line), `not in the evaluation: ${line}`);
});

test('the planted closures cause as many false alarms as the docs say', () => {
  const alarms = HELD_BACK().flatMap((portfolio) => score(portfolio).falseAlarms);
  const closures = alarms.filter((account) => account.planted.notes.some((note) => note.startsWith('Planned closure')));
  assert.ok(decisions.includes(`there were ${alarms.length} false alarms. ${closures.length} of them, or ${Math.floor((closures.length / alarms.length) * 100)}%`));
});

test('the most common result is the one the demo shows', () => {
  const tally = {};
  for (const portfolio of HELD_BACK()) {
    const { caught, falseAlarms } = score(portfolio);
    const key = `${caught.length}/${falseAlarms.length}`;
    tally[key] = (tally[key] ?? 0) + 1;
  }
  assert.equal(Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0], '16/2');
});

test('the walkthrough in the README works as written', () => {
  const portfolio = generate();
  const row = (name) => triage(portfolio).find((item) => item.account.name === name);
  assert.deepEqual(row('Tallowfen Furniture').reasons.map((reason) => reason.label), ['3 jobs late', 'Orders down 55%']);
  assert.deepEqual(score(portfolio).missed.map((account) => account.name), ['Hazelquay Insurance']);
  assert.ok(score(portfolio).falseAlarms.some((account) => account.name === 'Plumhaven Toys'));
  assert.deepEqual(score(portfolio, { ...DEFAULTS, dropJobs: 2 }).missed, []);
});
