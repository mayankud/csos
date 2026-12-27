import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workingHours, addWorkingHours, hoursWithUs } from '../site/js/clock.js';

const at = (text) => Date.parse(`${text}Z`);

test('a normal working day is eight hours', () => {
  assert.equal(workingHours(at('2026-11-10T00:00'), at('2026-11-11T00:00')), 8);
});

test('nights and weekends do not count', () => {
  assert.equal(workingHours(at('2026-11-10T17:00'), at('2026-11-11T09:00')), 0);
  assert.equal(workingHours(at('2026-11-13T16:00'), at('2026-11-16T10:00')), 2); // Friday to Monday
});

test('time running backwards is zero, not negative', () => {
  assert.equal(workingHours(at('2026-11-11T12:00'), at('2026-11-10T12:00')), 0);
});

test('adding working hours skips the weekend, in both directions', () => {
  assert.equal(addWorkingHours(at('2026-11-13T16:00'), 2), at('2026-11-16T10:00'));
  assert.equal(addWorkingHours(at('2026-11-16T10:00'), -2), at('2026-11-13T16:00'));
});

test('adding and measuring agree for many random spans', () => {
  for (let i = 1; i <= 300; i += 1) {
    const from = at('2026-06-01T00:00') + i * 7_777_777;
    const hours = (i * 1.37) % 90;
    assert.ok(Math.abs(workingHours(from, addWorkingHours(from, hours)) - hours) < 1e-6);
    assert.ok(Math.abs(workingHours(addWorkingHours(from, -hours), from) - hours) < 1e-6);
  }
});

test('the clock stops while we wait for the customer', () => {
  const job = { createdAt: at('2026-11-10T09:00'), deliveredAt: null, pauses: [{ from: at('2026-11-10T11:00'), to: at('2026-11-10T15:00') }] };
  assert.equal(hoursWithUs(job, at('2026-11-10T17:00')), 4);
});

test('overlapping pauses are not counted twice, and an open pause stops the clock for good', () => {
  const job = {
    createdAt: at('2026-11-10T09:00'),
    deliveredAt: null,
    pauses: [
      { from: at('2026-11-10T12:00'), to: at('2026-11-10T15:00') },
      { from: at('2026-11-10T11:00'), to: at('2026-11-10T13:00') },
      { from: at('2026-11-10T16:00'), to: null },
    ],
  };
  assert.equal(hoursWithUs(job, at('2026-11-12T17:00')), 3); // 09 to 11, then 15 to 16
});

test('a delivered job stops at delivery', () => {
  const job = { createdAt: at('2026-11-10T09:00'), deliveredAt: at('2026-11-10T14:00'), pauses: [] };
  assert.equal(hoursWithUs(job, at('2026-11-12T17:00')), 5);
});
