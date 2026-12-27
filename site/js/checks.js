// The six checks. Each one looks at a single customer and returns a reason to act, or null.

import { workingDays, workingHours, hoursWithUs, HOURS_PER_DAY } from './clock.js';
import { day, plural, oneDecimal, capital } from './format.js';

export const DEFAULTS = Object.freeze({
  dropPct: 35, // percent fewer jobs than usual over four weeks
  dropJobs: 3, // and at least this many fewer jobs
  quietTimes: 4, // times the customer's own usual gap between jobs
  lateHours: 8, // working hours past the promise
  waitingDays: 3, // working days a job has been parked
  replyHours: 8, // working hours a question has waited
});

const FOUR_WEEKS = 28 * 24 * 3_600_000;
const QUIET_FLOOR_DAYS = 5; // never call anyone quiet before a full working week

export const REASONS = {
  complaint: 'Complaint',
  reply: 'No reply',
  late: 'Late work',
  waiting: 'Stuck jobs',
  quiet: 'Gone quiet',
  less: 'Ordering less',
};

// The order matters. The first four are things we owe the customer, the last two are things
// we want from them. Nobody should be asked why they order less while their question sits unanswered.
const CHECKS = [openComplaint, noReply, lateWork, stuckJobs, goneQuiet, orderingLess];
const WE_OWE = new Set(['complaint', 'reply', 'late', 'waiting']);

export function check(account, now, settings = DEFAULTS) {
  const reasons = CHECKS.map((run) => run(account, now, settings)).filter(Boolean);
  // A customer who stopped ordering is also "ordering less". That is one cause, so it counts once.
  const quiet = reasons.some((reason) => reason.key === 'quiet');
  return reasons
    .filter((reason) => !(quiet && reason.key === 'less'))
    .sort((a, b) => WE_OWE.has(b.key) - WE_OWE.has(a.key) || b.serious - a.serious);
}

// Jobs in the last four weeks against the average of the three four-week blocks before them.
// Equal blocks hold the same number of working days, which calendar months do not.
export function orderLevel(account, now) {
  const inLast = (blocks, jobs) => jobs.filter((job) => job.createdAt > now - blocks * FOUR_WEEKS);
  const recentJobs = inLast(1, account.jobs);
  const earlierJobs = inLast(4, account.jobs).filter((job) => job.createdAt <= now - FOUR_WEEKS);
  const enoughHistory = account.since <= now - 4 * FOUR_WEEKS;
  const recent = recentJobs.length;
  const usual = earlierJobs.length / 3;
  const services = [...new Set([...recentJobs, ...earlierJobs].map((job) => job.service))]
    .map((service) => ({
      service,
      recent: recentJobs.filter((job) => job.service === service).length,
      usual: earlierJobs.filter((job) => job.service === service).length / 3,
    }))
    .sort((a, b) => (b.usual - b.recent) - (a.usual - a.recent));
  return { recent, usual, services, enoughHistory, change: usual ? (recent - usual) / usual : 0 };
}

function openComplaint(account, now) {
  const open = account.complaints.filter((item) => item.closedAt === null);
  if (!open.length) return null;
  return {
    key: 'complaint',
    serious: open.some((item) => item.serious),
    label: 'Complaint open',
    sentence: `${open[0].topic}. Opened on ${day(open[0].openedAt)} and still open.`,
    rule: 'Any open complaint is listed, whatever the size of the customer.',
    subject: open[0].topic,
    columns: ['Complaint', 'Opened', 'Kind'],
    rows: open.map((item) => [item.topic, day(item.openedAt), item.serious ? 'Serious' : 'Minor']),
  };
}

function noReply(account, now, settings) {
  const waiting = account.questions
    .filter((item) => item.answeredAt === null)
    .map((item) => ({ ...item, hours: workingHours(item.askedAt, now) }))
    .filter((item) => item.hours > settings.replyHours)
    .sort((a, b) => b.hours - a.hours);
  if (!waiting.length) return null;
  const [oldest] = waiting;
  return {
    key: 'reply',
    serious: oldest.hours > 3 * settings.replyHours,
    label: `No reply since ${day(oldest.askedAt)}`,
    sentence: `They asked about ${oldest.topic} and nobody has answered for ${span(oldest.hours)}.`,
    rule: `Listed when a question waits more than ${settings.replyHours} working hours.`,
    subject: oldest.topic,
    columns: ['Question about', 'Asked', 'Waiting'],
    rows: waiting.map((item) => [capital(item.topic), day(item.askedAt), span(item.hours)]),
  };
}

function lateWork(account, now, settings) {
  const late = account.jobs
    .filter((job) => job.deliveredAt === null)
    .map((job) => ({ ...job, over: hoursWithUs(job, now) - job.promised }))
    .filter((job) => job.over > settings.lateHours)
    .sort((a, b) => b.over - a.over);
  if (!late.length) return null;
  return {
    key: 'late',
    serious: late.length >= 3 || late[0].over > 2 * HOURS_PER_DAY,
    label: `${plural(late.length, 'job')} late`,
    sentence: `The worst one is ${span(late[0].over)} past the promised time. Time spent waiting for the customer is not counted.`,
    rule: `Listed when an open job is more than ${plural(settings.lateHours, 'working hour')} over its promise.`,
    columns: ['Job', 'Service', 'Promised', 'Over by'],
    rows: late.map((job) => [job.id, job.service, span(job.promised), span(job.over)]),
  };
}

function stuckJobs(account, now, settings) {
  const stuck = account.jobs
    .filter((job) => job.deliveredAt === null)
    .map((job) => ({ job, pause: job.pauses.find((pause) => pause.to === null) }))
    .filter(({ pause }) => pause)
    .map(({ job, pause }) => ({ ...job, waitingFor: pause.waitingFor, days: workingDays(pause.from, now) }))
    .filter((job) => job.days > settings.waitingDays)
    .sort((a, b) => b.days - a.days);
  if (!stuck.length) return null;
  return {
    key: 'waiting',
    serious: stuck.length >= 3 || stuck[0].days > 2 * settings.waitingDays,
    label: `${plural(stuck.length, 'job')} stuck`,
    sentence: `The longest has waited ${plural(Math.round(stuck[0].days), 'working day')} for ${stuck[0].waitingFor}.`,
    rule: `Listed when a job waits on the customer for more than ${plural(settings.waitingDays, 'working day')}.`,
    subject: [...new Set(stuck.map((job) => job.waitingFor))].join(' and '),
    columns: ['Job', 'Service', 'Waiting for', 'Days'],
    rows: stuck.map((job) => [job.id, job.service, capital(job.waitingFor), String(Math.round(job.days))]),
  };
}

function goneQuiet(account, now, settings) {
  const { jobs } = account;
  if (jobs.length < 4) return null; // too few jobs to know what is usual
  const last = jobs.at(-1).createdAt;
  const usualGap = workingDays(jobs[0].createdAt, last) / (jobs.length - 1);
  const silence = workingDays(last, now);
  const limit = Math.max(QUIET_FLOOR_DAYS, settings.quietTimes * usualGap);
  if (silence < limit) return null;
  const level = orderLevel(account, now);
  return {
    key: 'quiet',
    serious: silence >= 2 * limit,
    label: `Quiet since ${day(last)}`,
    sentence: `No new jobs for ${plural(Math.round(silence), 'working day')}. This customer usually orders every ${gap(usualGap)}.`,
    rule: `Listed after ${settings.quietTimes} times the customer's own usual gap, and never before ${QUIET_FLOOR_DAYS} working days.`,
    columns: ['Service', 'Last 4 weeks', 'Usual'],
    rows: level.services.map((item) => [item.service, String(item.recent), oneDecimal(item.usual)]),
  };
}

function orderingLess(account, now, settings) {
  const level = orderLevel(account, now);
  if (!level.enoughHistory) return null;
  const fewer = level.usual - level.recent;
  if (fewer < settings.dropJobs || -level.change * 100 < settings.dropPct) return null;
  const [biggest] = level.services;
  return {
    key: 'less',
    serious: level.change <= -0.6,
    label: `Orders down ${Math.round(-level.change * 100)}%`,
    sentence: `${plural(level.recent, 'job')} in the last 4 weeks, usually ${Math.round(level.usual)}. The biggest fall is in ${biggest.service.toLowerCase()}.`,
    rule: `Listed when orders are ${settings.dropPct}% or more below usual and at least ${plural(settings.dropJobs, 'job')} short.`,
    subject: biggest.service.toLowerCase(),
    columns: ['Service', 'Last 4 weeks', 'Usual'],
    rows: level.services.map((item) => [item.service, String(item.recent), oneDecimal(item.usual)]),
  };
}

// Working hours as something a person would say.
function span(hours) {
  if (hours < HOURS_PER_DAY) return plural(Math.max(1, Math.round(hours)), 'working hour');
  return plural(Math.round(hours / HOURS_PER_DAY), 'working day');
}

function gap(days) {
  if (days < 1.25) return 'working day';
  return `${oneDecimal(days)} working days`;
}
