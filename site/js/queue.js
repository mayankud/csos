// Turns reasons into a worklist: one row per customer, in the order they should be handled.

import { check, orderLevel, DEFAULTS } from './checks.js';

const STEPS = {
  complaint: (name) => `Call ${name}. Agree the fix and a date, then write down what was promised.`,
  reply: (name, reason) => `Answer ${name} about ${reason.subject}. If the answer is not ready, say when it will be.`,
  late: (name) => `Get a new delivery time from production, then tell ${name} before they have to ask.`,
  waiting: (name, reason) => `Chase ${name} for ${reason.subject}. Send one list that covers every parked job.`,
  quiet: (name) => `Call ${name} and ask what changed. Listen first, no sales pitch.`,
  less: (name, reason) => `Ask ${name} what changed in ${reason.subject}, since that is where orders fell most.`,
};

export function triage(portfolio, settings = DEFAULTS) {
  return portfolio.accounts
    .map((account) => {
      const reasons = check(account, portfolio.now, settings);
      const level = levelFor(reasons);
      const [lead] = reasons; // the reason to open with
      return {
        account,
        reasons,
        level,
        step: lead ? STEPS[lead.key](account.name, lead) : null,
        orders: orderLevel(account, portfolio.now),
      };
    })
    .sort(byPriority);
}

// Today: something serious, or three things at once. Otherwise this week.
export function levelFor(reasons) {
  if (!reasons.length) return 'fine';
  return reasons.some((reason) => reason.serious) || reasons.length >= 3 ? 'today' : 'week';
}

const LEVELS = ['today', 'week', 'fine'];
const seriousCount = (item) => item.reasons.filter((reason) => reason.serious).length;

// No weighted score. Every step of this order can be read out loud and argued with.
export function byPriority(a, b) {
  return LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)
    || seriousCount(b) - seriousCount(a)
    || b.reasons.length - a.reasons.length
    || b.orders.usual - a.orders.usual
    || a.account.name.localeCompare(b.account.name);
}
