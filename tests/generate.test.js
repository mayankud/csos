import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, NOW, OWNERS, SERVICES } from '../site/js/generate.js';
import { triage } from '../site/js/queue.js';
import { score, sweep } from '../site/js/evaluate.js';
import { DEFAULTS } from '../site/js/checks.js';

test('the same seed always builds the same portfolio', () => {
  assert.deepEqual(generate(5), generate(5));
  assert.notDeepEqual(generate(5), generate(6));
});

test('records are consistent across many portfolios', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const { accounts } = generate(seed);
    assert.equal(accounts.length, 36);
    assert.equal(new Set(accounts.map((account) => account.name)).size, 36);
    const jobs = accounts.flatMap((account) => account.jobs);
    assert.equal(new Set(jobs.map((job) => job.id)).size, jobs.length);
    for (const account of accounts) {
      assert.ok(OWNERS.includes(account.owner));
      assert.ok(account.since <= NOW);
      account.jobs.forEach((job, i) => {
        assert.equal(job.promised, SERVICES[job.service]);
        assert.ok(job.createdAt <= NOW);
        assert.ok(job.deliveredAt === null || (job.deliveredAt > job.createdAt && job.deliveredAt <= NOW));
        if (i) assert.ok(job.createdAt >= account.jobs[i - 1].createdAt);
        for (const pause of job.pauses) {
          assert.ok(pause.from >= job.createdAt && pause.from <= NOW);
          assert.ok(pause.to === null || (pause.to >= pause.from && pause.to <= NOW));
          assert.ok(!(job.deliveredAt !== null && pause.to === null), 'a delivered job cannot still be paused');
        }
      });
      for (const question of account.questions) assert.ok(question.askedAt <= NOW && (question.answeredAt ?? NOW) <= NOW);
      for (const complaint of account.complaints) assert.ok((complaint.closedAt ?? NOW) <= NOW);
    }
  }
});

test('the checks never look at the planted answers', () => {
  const portfolio = generate();
  const blind = { ...portfolio, accounts: portfolio.accounts.map(({ planted, ...account }) => account) };
  const result = (from) => triage(from).map((row) => [row.account.id, row.level, row.step]);
  assert.deepEqual(result(blind), result(portfolio));
});

test('the score counts every customer once', () => {
  const { caught, missed, falseAlarms, leftAlone } = score(generate());
  assert.equal(caught.length + missed.length, 17);
  assert.equal(new Set([...caught, ...missed, ...falseAlarms, ...leftAlone]).size, 36);
});

test('the demo portfolio gives the result quoted in the README', () => {
  const { caught, missed, falseAlarms } = score(generate());
  assert.deepEqual([caught.length, missed.length, falseAlarms.length], [16, 1, 2]);
});

test('a stricter drop rule never catches more', () => {
  const points = sweep(generate(), DEFAULTS, 'dropPct', [10, 20, 30, 40, 50, 60, 70, 80]);
  for (let i = 1; i < points.length; i += 1) assert.ok(points[i].caught <= points[i - 1].caught);
});
