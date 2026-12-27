// Runs the checks over many generated portfolios and prints the results as Markdown.
// Thresholds were chosen on seeds 1 to 200. The headline result uses seeds 2001 to 2200,
// which were not looked at while choosing.

import { generate, OWNERS } from '../site/js/generate.js';
import { DEFAULTS } from '../site/js/checks.js';
import { score } from '../site/js/evaluate.js';

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => generate(from + i));
export const CHOOSING = () => range(1, 200);
export const HELD_BACK = () => range(2001, 2200);

export function average(portfolios, settings = DEFAULTS) {
  const totals = { problems: 0, caught: 0, falseAlarms: 0 };
  for (const portfolio of portfolios) {
    const result = score(portfolio, settings);
    totals.problems += result.caught.length + result.missed.length;
    totals.caught += result.caught.length;
    totals.falseAlarms += result.falseAlarms.length;
  }
  const count = portfolios.length;
  return {
    problems: totals.problems / count,
    caught: totals.caught / count,
    falseAlarms: totals.falseAlarms / count,
    perOwner: (totals.caught + totals.falseAlarms) / count / OWNERS.length,
  };
}

const row = (label, result) =>
  `| ${label} | ${result.caught.toFixed(1)} of ${result.problems} | ${result.falseAlarms.toFixed(1)} | ${result.perOwner.toFixed(1)} |`;
const HEAD = (first) => `| ${first} | Problems caught | False alarms | Accounts per owner |\n|---|---|---|---|`;

export function report() {
  const choosing = CHOOSING();
  const lines = [HEAD('Held back seeds'), row('Default rules', average(HELD_BACK()))];
  const sweeps = {
    dropPct: ['Drop against usual', [10, 20, 30, 35, 40, 50, 60], (v) => `${v}%`],
    dropJobs: ['Fewest jobs lost', [1, 2, 3, 4, 6, 8], (v) => `${v}`],
    quietTimes: ['Times the usual gap', [2, 3, 4, 5, 6, 8], (v) => `${v}x`],
    lateHours: ['Hours past the promise', [0, 2, 4, 6, 8, 16], (v) => `${v} h`],
    waitingDays: ['Days parked', [1, 2, 3, 4, 5, 7], (v) => `${v}`],
    replyHours: ['Hours without a reply', [2, 4, 8, 12, 16, 24], (v) => `${v} h`],
  };
  for (const [key, [label, values, show]] of Object.entries(sweeps)) {
    lines.push('', HEAD(label));
    for (const value of values) {
      const chosen = value === DEFAULTS[key];
      lines.push(row(chosen ? `**${show(value)}**` : show(value), average(choosing, { ...DEFAULTS, [key]: value })));
    }
  }
  return lines.join('\n');
}

if (process.argv[1]?.endsWith('evaluate.mjs')) console.log(report());
