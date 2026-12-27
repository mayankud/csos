// Invents the customers of a fictional translation agency: who they are, what they ordered,
// what they asked and what went wrong. Nothing here comes from a real company.
//
// Each customer is given a situation first and records second, so we know which accounts
// really need help. That answer is stored under `planted`, and only the evaluation reads it.

import { randomFrom } from './random.js';
import { addWorkingHours, HOURS_PER_DAY } from './clock.js';

export const NOW = Date.UTC(2026, 10, 12, 15); // Thursday 12 November 2026, 15:00 UTC
export const DEMO_SEED = 3153; // a typical one, see docs/decisions.md
export const WEEKS = 26;

const DAY = 24 * 3_600_000;
const WEEK = 7 * DAY;
const HOURS_PER_WEEK = 5 * HOURS_PER_DAY;

export const OWNERS = ['Ines', 'Kofi', 'Leila', 'Tomas'];

// Promised turnaround in working hours.
export const SERVICES = { Proofreading: 8, Translation: 16, Subtitling: 32, 'Voice-over': 40 };

const NAMES = [
  'Amberthwaite Schools', 'Birchlantern Media', 'Brindlemoor Hotels', 'Cindervale Motors',
  'Copperjay Audio', 'Driftmoor Logistics', 'Dunmarrow Outdoor', 'Elderwisp Skincare',
  'Fennimoor Beauty', 'Gritvale Tools', 'Hazelquay Insurance', 'Inkwold Publishing',
  'Junipertide Cruises', 'Kestrelby Software', 'Lanternfold Theatre', 'Larkspire Museums',
  'Marrowglen Medical', 'Mosswick Pharma', 'Nettlebrae Legal', 'Oatlark Foods',
  'Orrinshade Films', 'Pennyfinch Retail', 'Plumhaven Toys', 'Quartzbeck Machines',
  'Quillfern Press', 'Rookendale Wines', 'Sablewick Games', 'Saltmere Fisheries',
  'Tallowfen Furniture', 'Thistlecove Travel', 'Umberlow Fashion', 'Violetmarsh Health',
  'Willowcrag Ceramics', 'Wrenhollow Learning', 'Yarrowmead Dairy', 'Zephyrcote Parks',
];

const WAITING_FOR = ['the source files', 'glossary approval', 'the speaker names', 'the brand guide'];
const TOPICS = ['a rush delivery', 'the invoice layout', 'a new target language', 'the glossary', 'file formats'];
const COMPLAINTS = ['Wrong product names in the delivered text', 'Subtitles out of sync', 'Delivered in the wrong file format', 'Old glossary used again'];

// Jobs per week for each size of customer.
const SIZES = { large: [5, 9], medium: [2, 4.5], small: [0.8, 1.6], rare: [0.3, 0.6] };

// Would a good account manager step in?
const SITUATIONS = {
  fading: { act: true, note: 'Orders have been fading for six weeks' },
  silent: { act: true, note: 'Stopped ordering without saying why' },
  late: { act: true, note: 'Several jobs are well past the promised time' },
  stuck: { act: true, note: 'Jobs have been parked for days and nobody is chasing' },
  ignored: { act: true, note: 'A question was left without a reply' },
  complaint: { act: true, note: 'A complaint is still open' },
  steady: { act: false, note: 'Nothing is wrong' },
  growing: { act: false, note: 'Orders are growing' },
  closure: { act: false, note: 'Planned closure, agreed with the customer in advance' },
  rare: { act: false, note: 'Only ever orders now and then' },
  newcomer: { act: false, note: 'New customer, still ramping up' },
  slip: { act: false, note: 'One job is a few hours over and about to be delivered' },
  asked: { act: false, note: 'Asked a question today and the reply is on its way' },
};

// The mix of 36 customers. Which name gets which situation changes with the seed.
const CAST = [
  ['large', 'fading', 'late'], ['large', 'fading'], ['medium', 'fading'], ['medium', 'fading'], ['small', 'fading'],
  ['large', 'silent'], ['medium', 'silent'], ['small', 'silent'],
  ['large', 'late'], ['medium', 'late'],
  ['large', 'stuck', 'ignored'], ['medium', 'stuck'], ['small', 'stuck'],
  ['medium', 'ignored'], ['small', 'ignored'],
  ['large', 'complaint', 'late'], ['medium', 'complaint'],
  ['large', 'steady'], ['large', 'steady'], ['large', 'steady'], ['medium', 'steady'], ['medium', 'steady'],
  ['medium', 'steady'], ['small', 'steady'], ['small', 'steady'],
  ['large', 'growing'], ['medium', 'growing'],
  ['large', 'closure'], ['medium', 'closure'],
  ['rare', 'rare'], ['rare', 'rare'], ['rare', 'rare'],
  ['medium', 'newcomer'], ['small', 'newcomer'],
  ['medium', 'slip'], ['medium', 'asked'],
];

export function generate(seed = DEMO_SEED) {
  const random = randomFrom(seed);
  const names = random.shuffle(NAMES);
  const accounts = CAST.map(([size, ...situations], index) => ({
    name: names[index],
    owner: OWNERS[index % OWNERS.length],
    ...history(random, size, situations),
    planted: {
      act: situations.some((key) => SITUATIONS[key].act),
      notes: situations.map((key) => SITUATIONS[key].note),
    },
  })).sort((a, b) => a.name.localeCompare(b.name));

  accounts.forEach((account, index) => { account.id = `c${String(index + 1).padStart(2, '0')}`; });
  accounts
    .flatMap((account) => account.jobs)
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((job, index) => { job.id = `J${1001 + index}`; });

  return { now: NOW, seed, accounts };
}

function history(random, size, situations) {
  const has = (key) => situations.includes(key);
  const perWeek = random.between(...SIZES[size]);
  const fadeTo = random.between(0.15, 0.5);
  const silentWeeks = random.between(2, 5);
  const favourite = random.pick(Object.keys(SERVICES));

  // How busy this customer is in a given week, where 1 is normal.
  const busy = (weeksAgo) => {
    if (has('newcomer')) return weeksAgo < 5 ? 1 : 0;
    if (has('silent')) return weeksAgo < silentWeeks ? 0 : 1;
    if (has('fading')) return weeksAgo < 6 ? fadeTo + ((1 - fadeTo) * weeksAgo) / 6 : 1;
    if (has('closure')) return weeksAgo < 2 ? 0.1 : 1;
    if (has('growing')) return 0.6 + (0.6 * (WEEKS - weeksAgo)) / WEEKS;
    return 1;
  };

  const jobs = [];
  const questions = [];
  for (let weeksAgo = WEEKS - 1; weeksAgo >= 0; weeksAgo -= 1) {
    const weekStart = NOW - (weeksAgo + 1) * WEEK;
    const anyMoment = () => addWorkingHours(weekStart, random.between(0, HOURS_PER_WEEK));
    const expected = perWeek * busy(weeksAgo) * random.between(0.7, 1.3);
    const count = Math.floor(expected) + (random.chance(expected % 1) ? 1 : 0);
    for (let i = 0; i < count; i += 1) jobs.push(ordinaryJob(random, anyMoment(), favourite));
    if (count > 0 && random.chance(0.3)) questions.push(ordinaryQuestion(random, anyMoment()));
  }

  const replaceLatest = (count, build) => {
    jobs.sort((a, b) => a.createdAt - b.createdAt).splice(-count, count);
    for (let i = 0; i < count; i += 1) jobs.push(build());
  };
  if (has('late')) replaceLatest(random.whole(2, 4), () => overdueJob(random, favourite, random.between(5, 30)));
  if (has('slip')) replaceLatest(1, () => overdueJob(random, favourite, random.between(1, 6)));
  if (has('stuck')) replaceLatest(random.whole(1, 3), () => parkedJob(random, favourite));
  if (has('ignored')) questions.push(openQuestion(random, random.between(9, 40)));
  if (has('asked')) questions.push(openQuestion(random, random.between(1, 7)));

  const complaints = [];
  if (random.chance(0.15)) {
    const openedAt = NOW - random.between(40, 150) * DAY;
    complaints.push({ topic: random.pick(COMPLAINTS), serious: false, openedAt, closedAt: openedAt + random.between(1, 6) * DAY });
  }
  if (has('complaint')) {
    complaints.push({ topic: random.pick(COMPLAINTS), serious: random.chance(0.5), openedAt: addWorkingHours(NOW, -random.between(4, 40)), closedAt: null });
  }

  jobs.sort((a, b) => a.createdAt - b.createdAt);
  questions.sort((a, b) => a.askedAt - b.askedAt);
  const since = has('newcomer') ? jobs[0]?.createdAt ?? NOW - 4 * WEEK : NOW - random.between(240, 1400) * DAY;
  return { since, jobs, questions, complaints };
}

const chooseService = (random, favourite) => (random.chance(0.55) ? favourite : random.pick(Object.keys(SERVICES)));

function ordinaryJob(random, createdAt, favourite) {
  const service = chooseService(random, favourite);
  const promised = SERVICES[service];
  const effort = promised * (random.chance(0.04) ? random.between(1.02, 1.25) : random.between(0.45, 0.95));
  const paused = random.chance(0.12) ? random.between(2, 14) : 0;
  const pauseStart = addWorkingHours(createdAt, effort * random.between(0.1, 0.4));
  const pauseEnd = addWorkingHours(pauseStart, paused);
  const finished = addWorkingHours(createdAt, effort + paused);
  const pauses = paused && pauseStart < NOW
    ? [{ from: pauseStart, to: pauseEnd < NOW ? pauseEnd : null, waitingFor: random.pick(WAITING_FOR) }]
    : [];
  return { service, promised, createdAt, pauses, deliveredAt: finished <= NOW ? finished : null };
}

function overdueJob(random, favourite, hoursOver) {
  const service = chooseService(random, favourite);
  const promised = SERVICES[service];
  return { service, promised, createdAt: addWorkingHours(NOW, -(promised + hoursOver)), pauses: [], deliveredAt: null };
}

function parkedJob(random, favourite) {
  const service = chooseService(random, favourite);
  const pausedAt = addWorkingHours(NOW, -random.between(2.5, 9) * HOURS_PER_DAY);
  return {
    service,
    promised: SERVICES[service],
    createdAt: addWorkingHours(pausedAt, -random.between(1, 5)),
    pauses: [{ from: pausedAt, to: null, waitingFor: random.pick(WAITING_FOR) }],
    deliveredAt: null,
  };
}

function ordinaryQuestion(random, askedAt) {
  const answeredAt = addWorkingHours(askedAt, random.chance(0.05) ? random.between(8, 14) : random.between(0.5, 6));
  return { topic: random.pick(TOPICS), askedAt, answeredAt: answeredAt <= NOW ? answeredAt : null };
}

function openQuestion(random, hoursAgo) {
  return { topic: random.pick(TOPICS), askedAt: addWorkingHours(NOW, -hoursAgo), answeredAt: null };
}
