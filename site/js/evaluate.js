// Compares what the checks flag with the problems the generator planted.
// This shows how the rules trade off against each other. It says nothing about real customers.

import { check, DEFAULTS } from './checks.js';

export function score(portfolio, settings = DEFAULTS) {
  const result = { caught: [], missed: [], falseAlarms: [], leftAlone: [] };
  for (const account of portfolio.accounts) {
    const flagged = check(account, portfolio.now, settings).length > 0;
    if (account.planted.act) result[flagged ? 'caught' : 'missed'].push(account);
    else result[flagged ? 'falseAlarms' : 'leftAlone'].push(account);
  }
  return result;
}

export function sweep(portfolio, settings, key, values) {
  return values.map((value) => {
    const { caught, falseAlarms } = score(portfolio, { ...settings, [key]: value });
    return { value, caught: caught.length, falseAlarms: falseAlarms.length };
  });
}
