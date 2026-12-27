import { h } from './dom.js';
import { generate, OWNERS, WEEKS } from './generate.js';
import { DEFAULTS, REASONS } from './checks.js';
import { triage } from './queue.js';
import { score, sweep } from './evaluate.js';
import { strip, fitted, orderChart, tradeoffChart, weeklyJobs } from './charts.js';
import { day, longDay, isoDay, plural, oneDecimal, signedPercent } from './format.js';

const portfolio = generate();
const { now } = portfolio;
const main = document.getElementById('main');
const toast = document.getElementById('toast');
const wide = window.matchMedia('(min-width: 1080px)');

const FRIDAY = now + ((5 - new Date(now).getUTCDay() + 7) % 7) * 24 * 3_600_000;
const WHY_NOT = ['Planned or seasonal', 'Already known', 'Wrong data', 'Too small to matter'];

// Everything lives in memory. Reloading the page starts the demo again.
const state = {
  settings: { ...DEFAULTS },
  owner: '',
  reason: '',
  show: 'open',
  form: '',
  find: '',
  sort: { by: 'priority', up: true },
  rule: 'dropPct',
  decisions: new Map(),
};

const weeksOf = new Map(portfolio.accounts.map((account) => [account.id, weeklyJobs(account, now, WEEKS)]));
let rows = triage(portfolio, state.settings);

// ---------- routing ----------

function route() {
  const [, page, id] = location.hash.split('/');
  return { page: ['queue', 'accounts', 'rules'].includes(page) ? page : 'queue', id: weeksOf.has(id) ? id : null };
}

function render({ focus = false } = {}) {
  const { page, id } = route();
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === `#/${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const views = { queue: queuePage, accounts: id ? accountPage : accountsPage, rules: rulesPage };
  main.replaceChildren(views[page](id));
  const title = main.querySelector('h1')?.textContent ?? '';
  document.title = title ? `${title} | CSOS` : 'CSOS';
  if (focus) {
    const target = (id && main.querySelector('.detail h2')) || main.querySelector('h1');
    target?.focus({ preventScroll: Boolean(id) && wide.matches });
    if (!(id && page === 'queue' && wide.matches)) window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', () => {
  state.form = '';
  render({ focus: true });
});

let toastTimer;
function say(message) {
  toast.textContent = message;
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('on'), 4000);
}

// ---------- queue ----------

const statusOf = (row) => state.decisions.get(row.account.id)?.status ?? 'open';

function lists() {
  const mine = rows.filter((row) => !state.owner || ownerNow(row) === state.owner);
  return {
    open: mine.filter((row) => row.level !== 'fine' && statusOf(row) === 'open'),
    planned: mine.filter((row) => statusOf(row) === 'planned'),
    closed: mine.filter((row) => ['done', 'dismissed'].includes(statusOf(row))),
    fine: mine.filter((row) => row.level === 'fine' && statusOf(row) === 'open'),
  };
}

const ownerNow = (row) => state.decisions.get(row.account.id)?.who ?? row.account.owner;

function queuePage(id) {
  const all = lists();
  const shown = all[state.show].filter((row) => !state.reason || row.reasons.some((reason) => reason.key === state.reason));
  const selected = rows.find((row) => row.account.id === id) ?? shown[0];
  const today = all.open.filter((row) => row.level === 'today').length;
  const count = all.open.length;

  return h('div', { class: `split${id ? ' has-choice' : ''}` },
    h('section', { class: 'list', 'aria-labelledby': 'title' },
      h('h1', { id: 'title', tabindex: '-1' }, count ? `${plural(count, 'account')} ${count === 1 ? 'needs' : 'need'} a next step` : 'Nothing left to plan'),
      h('p', { class: 'lede' }, `${today} to handle today, ${count - today} this week. The other ${all.fine.length} look fine.`),
      changedRulesNote(),
      h('div', { class: 'toolbar' },
        h('div', { class: 'segments', role: 'group', 'aria-label': 'Which accounts to show' },
          segment('open', 'To plan', count), segment('planned', 'Planned', all.planned.length), segment('closed', 'Closed', all.closed.length)),
        picker('Owner', 'owner', [['', 'Everyone'], ...OWNERS.map((name) => [name, name])]),
        picker('Reason', 'reason', [['', 'Any reason'], ...Object.entries(REASONS)])),
      shown.length ? groups(shown, selected) : emptyList(),
      h('details', { class: 'order' }, h('summary', {}, 'How this list is ordered'),
        h('p', {}, 'Today means at least one serious reason, or three reasons at once. Everything else is for this week.'),
        h('p', {}, 'Within a group, more serious reasons come first, then more reasons, then bigger customers. There is no hidden score.'))),
    h('aside', { class: 'detail', 'aria-label': 'Selected account' },
      h('a', { class: 'back', href: '#/queue' }, 'Back to the queue'),
      selected ? detail(selected, shown) : h('p', { class: 'empty' }, 'Choose an account to see why it is listed.')));
}

function segment(key, label, count) {
  return h('button', {
    type: 'button', 'aria-pressed': String(state.show === key),
    onclick: () => { state.show = key; goToList(`[data-show="${key}"]`); }, 'data-show': key,
  }, label, h('span', { class: 'count' }, ` ${count}`));
}

function picker(label, key, options) {
  const id = `pick-${key}`;
  return h('div', { class: 'field field-inline' },
    h('label', { for: id }, label),
    h('select', { id, onchange: (event) => { state[key] = event.target.value; goToList(`#${id}`); } },
      options.map(([value, text]) => h('option', { value, selected: state[key] === value }, text))));
}

// Changing a filter clears the chosen account and keeps the keyboard where it was.
function goToList(selector) {
  state.form = '';
  if (route().id) history.replaceState(null, '', '#/queue');
  render();
  main.querySelector(selector)?.focus();
}

function groups(shown, selected) {
  const parts = state.show === 'open'
    ? [['Today', shown.filter((row) => row.level === 'today')], ['This week', shown.filter((row) => row.level === 'week')]]
    : [[state.show === 'planned' ? 'Planned' : 'Closed', shown]];
  return parts.filter(([, items]) => items.length).map(([title, items]) => [
    h('h2', { class: 'group' }, title, h('span', { class: 'count' }, ` ${items.length}`)),
    h('ol', { class: 'rows' }, items.map((row) => queueRow(row, row === selected))),
  ]);
}

function queueRow(row, current) {
  const { account, orders } = row;
  const decision = state.decisions.get(account.id);
  return h('li', {}, h('a', { class: 'row', href: `#/queue/${account.id}`, 'aria-current': current ? 'true' : null },
    h('span', { class: 'row-name' }, account.name),
    h('span', { class: 'row-owner' }, decision?.status === 'planned' ? `${decision.who} by ${day(Date.parse(decision.by))}` : ownerNow(row)),
    h('span', { class: 'row-why' }, decision && decision.status !== 'planned' ? h('span', { class: 'tag' }, closedLabel(decision)) : tags(row.reasons)),
    h('span', { class: 'row-orders' }, strip(weeksOf.get(account.id)), h('span', {}, ordersText(orders)))));
}

const tags = (reasons) => reasons.map((reason) => h('span', { class: reason.serious ? 'tag tag-serious' : 'tag tag-mild' }, reason.label));
const closedLabel = (decision) => (decision.status === 'done' ? 'Done' : `Not a problem: ${decision.why.toLowerCase()}`);
const ordersText = (orders) => (orders.enoughHistory ? `${plural(orders.recent, 'job')}, usually ${Math.round(orders.usual)}` : `${plural(orders.recent, 'job')}, new customer`);

function emptyList() {
  const filtered = state.owner || state.reason;
  const text = { open: 'Every account here has a plan.', planned: 'No plans yet. Open an account and save its next step.', closed: 'Nothing closed yet.' }[state.show];
  return h('div', { class: 'empty' },
    h('p', {}, filtered ? 'No accounts match these filters.' : text),
    filtered && h('button', { type: 'button', class: 'button', onclick: () => { state.owner = ''; state.reason = ''; goToList('#pick-owner'); } }, 'Clear filters'));
}

function changedRulesNote() {
  if (!Object.keys(DEFAULTS).some((key) => state.settings[key] !== DEFAULTS[key])) return null;
  return h('p', { class: 'note' }, 'You changed the rules, so this list differs from the default. ',
    h('button', { type: 'button', class: 'link', onclick: () => { setRules({ ...DEFAULTS }); goToList('h1'); } }, 'Use the default rules'));
}

// ---------- one account ----------

function accountPage(id) {
  const row = rows.find((item) => item.account.id === id);
  return h('div', { class: 'single' }, h('h1', { class: 'hidden' }, row.account.name),
    h('div', { class: 'detail' }, h('a', { class: 'back', href: '#/accounts' }, 'Back to accounts'), detail(row, [])));
}

function detail(row, siblings) {
  const { account, reasons, orders } = row;
  const open = account.jobs.filter((job) => job.deliveredAt === null).length;
  return [
    h('h2', { tabindex: '-1' }, account.name),
    h('p', { class: 'facts' }, `${account.owner} looks after this customer. With us since ${new Date(account.since).getUTCFullYear()}, ${plural(open, 'open job')}.`),
    (reasons.length > 0 || state.decisions.has(account.id)) && nextStep(row, siblings),
    h('section', {},
      h('h3', {}, reasons.length ? 'Why it is listed' : 'Why it is not listed'),
      reasons.length ? reasons.map(evidence) : h('p', {}, 'None of the six checks found a reason to act.')),
    h('section', {},
      h('h3', {}, 'Jobs per week'),
      fitted((width) => orderChart(weeksOf.get(account.id), orders.enoughHistory ? orders.usual / 4 : 0, account.name, width), 'chart-orders'),
      h('p', { class: 'small' }, orders.enoughHistory
        ? `Dark bars are the last 4 weeks. The dashed line is the usual level, ${oneDecimal(orders.usual / 4)} a week.`
        : 'Dark bars are the last 4 weeks. There is not enough history to say what is usual.')),
    h('p', { class: 'small' }, 'All waiting times are working time, Monday to Friday, 09:00 to 17:00 UTC.'),
  ];
}

function evidence(reason) {
  return h('div', { class: 'reason' },
    h('h4', {}, h('span', { class: reason.serious ? 'tag tag-serious' : 'tag tag-mild' }, reason.label)),
    h('p', {}, reason.sentence),
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, reason.columns.map((name) => h('th', { scope: 'col' }, name)))),
      h('tbody', {}, reason.rows.map((cells) => h('tr', {}, cells.map((cell) => h('td', {}, cell))))))),
    h('p', { class: 'small' }, reason.rule));
}

function nextStep(row, siblings) {
  const { account } = row;
  const decision = state.decisions.get(account.id);
  const next = siblings.find((item) => item.account.id !== account.id && statusOf(item) === 'open');
  const body = state.form === 'done' ? doneForm(row)
    : state.form === 'dismiss' ? dismissForm(row)
      : decision && state.form !== 'plan' ? summary(row, decision)
        : planForm(row, decision);
  return h('section', { class: 'step' }, h('h3', {}, 'Next step'), body,
    decision && !state.form && next && route().page === 'queue' && h('p', { class: 'onward' }, h('a', { href: `#/queue/${next.account.id}` }, `Next: ${next.account.name}`)));
}

function planForm(row, decision) {
  const { account } = row;
  const suggested = row.level === 'today' ? now : FRIDAY;
  return h('form', { novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    const form = event.target;
    if (!valid(form, { step: 'Write what should happen next.', by: `Choose a date from ${day(now)} onwards.` })) return;
    decide(account, { status: 'planned', step: form.step.value.trim(), who: form.who.value, by: form.by.value }, `Plan saved. ${form.who.value} has it.`);
  } },
  field('What to do', h('textarea', { name: 'step', rows: 3, required: true }, decision?.step ?? row.step ?? '')),
  h('div', { class: 'pair' },
    field('Who', h('select', { name: 'who' }, OWNERS.map((name) => h('option', { selected: name === (decision?.who ?? account.owner) }, name)))),
    field('By', h('input', { name: 'by', type: 'date', required: true, min: isoDay(now), value: decision?.by ?? isoDay(suggested) }))),
  h('div', { class: 'buttons' }, h('button', { class: 'button primary' }, 'Save plan'), decision && cancel()),
  !decision && h('div', { class: 'buttons or' }, h('span', {}, 'Or close it:'), openForm('done', 'Mark as done'), openForm('dismiss', 'Not a problem')));
}

function doneForm({ account }) {
  return h('form', { novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    const form = event.target;
    if (!valid(form, { note: 'Write one line about what happened, so the next person knows.' })) return;
    decide(account, { ...state.decisions.get(account.id), status: 'done', note: form.note.value.trim() }, `${account.name} closed.`);
  } },
  field('What happened?', h('textarea', { name: 'note', rows: 3, required: true })),
  h('div', { class: 'buttons' }, h('button', { class: 'button primary' }, 'Close as done'), cancel()));
}

function dismissForm({ account, reasons }) {
  return h('form', { onsubmit: (event) => {
    event.preventDefault();
    const why = event.target.why.value;
    decide(account, { status: 'dismissed', why, reasons: reasons.map((reason) => reason.key) }, `${account.name} closed. The Rules page now counts this.`);
  } },
  h('fieldset', {}, h('legend', {}, 'Why is this not a problem?'),
    WHY_NOT.map((text, i) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'why', value: text, checked: i === 0 }), text))),
  h('div', { class: 'buttons' }, h('button', { class: 'button primary' }, 'Close as not a problem'), cancel()));
}

function summary(row, decision) {
  const { account } = row;
  const reopen = h('button', { type: 'button', class: 'button', onclick: () => decide(account, null, `${account.name} is back in the queue.`) }, 'Put back in the queue');
  if (decision.status === 'planned') {
    return [
      h('p', { class: 'said' }, decision.step),
      h('p', { class: 'facts' }, `${decision.who} will do this by ${longDay(Date.parse(decision.by))}.`),
      h('div', { class: 'buttons' }, openForm('done', 'Mark as done', true), openForm('plan', 'Change plan'), reopen),
    ];
  }
  return [
    h('p', { class: 'said' }, decision.status === 'done' ? decision.note : `Not a problem: ${decision.why.toLowerCase()}.`),
    h('div', { class: 'buttons' }, reopen),
  ];
}

function field(label, control) {
  const id = `f-${control.getAttribute('name')}`;
  control.setAttribute('id', id);
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, h('p', { class: 'error', id: `${id}-error` }));
}

function valid(form, messages) {
  let first = null;
  for (const [name, message] of Object.entries(messages)) {
    const control = form.elements[name];
    const wrong = !control.checkValidity() || !control.value.trim();
    const error = document.getElementById(`f-${name}-error`);
    error.textContent = wrong ? message : '';
    control.toggleAttribute('aria-invalid', wrong);
    if (wrong) { control.setAttribute('aria-invalid', 'true'); control.setAttribute('aria-describedby', error.id); first ??= control; }
  }
  first?.focus();
  return !first;
}

const openForm = (key, label, primary) => h('button', { type: 'button', class: primary ? 'button primary' : 'button', onclick: () => swapForm(key) }, label);
const cancel = () => h('button', { type: 'button', class: 'button', onclick: () => swapForm('') }, 'Cancel');

function swapForm(key) {
  state.form = key;
  render();
  main.querySelector('.step textarea, .step input, .step button')?.focus();
}

function decide(account, decision, message) {
  if (decision) state.decisions.set(account.id, decision);
  else state.decisions.delete(account.id);
  state.form = '';
  // Stay on this account, so the change is visible where it was made.
  if (route().page === 'queue' && route().id !== account.id) history.replaceState(null, '', `#/queue/${account.id}`);
  render();
  main.querySelector('.detail h2')?.focus({ preventScroll: true });
  say(message);
}

// ---------- accounts ----------

const LEVEL_NAMES = { today: 'Today', week: 'This week', fine: 'Fine' };
const COLUMNS = [
  ['name', 'Account', (row) => row.account.name],
  ['owner', 'Owner', (row) => row.account.owner],
  ['priority', 'Status', (row) => rows.indexOf(row)],
  ['recent', 'Last 4 weeks', (row) => row.orders.recent],
  ['usual', 'Usual', (row) => (row.orders.enoughHistory ? row.orders.usual : -1)],
  ['change', 'Change', (row) => (row.orders.enoughHistory ? row.orders.change : 9)],
];

function accountsPage() {
  const holder = h('div', { class: 'scroll' });
  const draw = () => holder.replaceChildren(accountsTable());
  const find = h('input', { id: 'find', type: 'search', value: state.find, autocomplete: 'off', oninput: (event) => { state.find = event.target.value; draw(); } });
  draw();
  holder.addEventListener('resort', (event) => { draw(); holder.querySelector(`[data-sort="${event.detail}"]`)?.focus(); });
  return h('section', { 'aria-labelledby': 'title' },
    h('h1', { id: 'title', tabindex: '-1' }, `${portfolio.accounts.length} accounts`),
    h('p', { class: 'lede' }, 'Every customer, including the ones the checks leave alone.'),
    h('div', { class: 'toolbar' }, h('div', { class: 'field field-inline' }, h('label', { for: 'find' }, 'Find an account'), find)),
    holder);
}

function accountsTable() {
  const { by, up } = state.sort;
  const value = COLUMNS.find(([key]) => key === by)[2];
  const wanted = state.find.trim().toLowerCase();
  const shown = rows.filter((row) => row.account.name.toLowerCase().includes(wanted));
  shown.sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (up ? 1 : -1);
  });
  if (!shown.length) return h('p', { class: 'empty' }, `No account called "${state.find.trim()}".`);
  return h('table', { class: 'accounts' },
    h('thead', {}, h('tr', {},
      COLUMNS.map(([key, label]) => h('th', { scope: 'col', class: `col-${key}`, 'aria-sort': by === key ? (up ? 'ascending' : 'descending') : null },
        h('button', { type: 'button', 'data-sort': key, onclick: (event) => {
          state.sort = { by: key, up: by === key ? !up : true };
          event.target.closest('.scroll').dispatchEvent(new CustomEvent('resort', { detail: key }));
        } }, label))),
      h('th', { scope: 'col', class: 'col-weeks' }, `Last ${WEEKS} weeks`))),
    h('tbody', {}, shown.map((row) => h('tr', {},
      h('th', { scope: 'row' }, h('a', { href: `#/accounts/${row.account.id}` }, row.account.name)),
      h('td', { class: 'col-owner' }, row.account.owner),
      h('td', {}, row.level === 'fine' ? LEVEL_NAMES.fine : h('span', { class: row.level === 'today' ? 'tag tag-serious' : 'tag tag-mild' }, LEVEL_NAMES[row.level])),
      h('td', { class: 'num' }, String(row.orders.recent)),
      h('td', { class: 'num col-usual' }, row.orders.enoughHistory ? String(Math.round(row.orders.usual)) : 'New'),
      h('td', { class: 'num' }, row.orders.enoughHistory ? signedPercent(row.orders.change) : 'New'),
      h('td', { class: 'col-weeks' }, strip(weeksOf.get(row.account.id)))))));
}

// ---------- rules ----------

const hours = (value) => plural(value, 'working hour');
const RULES = [
  { key: 'dropPct', name: 'Drop in orders', from: 10, to: 80, step: 5, show: (v) => `${v}%`, say: (v) => `${v}% below usual`, why: 'Lower finds trouble sooner. It also lists customers who had one slow month.' },
  { key: 'dropJobs', name: 'Smallest loss that counts', from: 1, to: 10, step: 1, show: String, say: (v) => plural(v, 'job'), why: 'Stops a customer who went from 4 jobs to 2 from looking like a crisis.' },
  { key: 'quietTimes', name: 'Gone quiet', from: 2, to: 10, step: 1, show: (v) => `${v}x`, say: (v) => `${v} times the usual gap`, why: 'Compared with each customer\'s own habit, so rare buyers are not chased.' },
  { key: 'lateHours', name: 'Late work', from: 0, to: 24, step: 2, show: (v) => `${v} h`, say: (v) => `${hours(v)} over`, why: 'A job one hour over does not need a phone call.' },
  { key: 'waitingDays', name: 'Stuck jobs', from: 1, to: 8, step: 1, show: String, say: (v) => plural(v, 'working day'), why: 'Gives the customer time to send what we asked for before we chase.' },
  { key: 'replyHours', name: 'Unanswered question', from: 2, to: 32, step: 2, show: (v) => `${v} h`, say: hours, why: 'One working day. Shorter lists questions that were asked this morning.' },
];

function setRules(settings) {
  state.settings = settings;
  rows = triage(portfolio, settings);
}

function rulesPage() {
  const results = h('div', { class: 'results' });
  const heading = h('h1', { id: 'title', tabindex: '-1' });
  const draw = () => {
    const outcome = score(portfolio, state.settings);
    const problems = outcome.caught.length + outcome.missed.length;
    heading.textContent = `The rules catch ${outcome.caught.length} of ${problems} problems, with ${plural(outcome.falseAlarms.length, 'false alarm')}`;
    results.replaceChildren(...ruleResults(outcome));
  };
  const sliders = RULES.map((rule) => {
    const output = h('output', { for: `rule-${rule.key}` }, rule.say(state.settings[rule.key]));
    const input = h('input', {
      id: `rule-${rule.key}`, type: 'range', min: rule.from, max: rule.to, step: rule.step, value: state.settings[rule.key],
      'aria-describedby': `why-${rule.key}`, 'aria-valuetext': rule.say(state.settings[rule.key]),
      oninput: (event) => {
        const value = Number(event.target.value);
        state.rule = rule.key;
        setRules({ ...state.settings, [rule.key]: value });
        output.textContent = rule.say(value);
        event.target.setAttribute('aria-valuetext', rule.say(value));
        draw();
      },
    });
    return h('div', { class: 'rule' },
      h('div', { class: 'rule-head' }, h('label', { for: `rule-${rule.key}` }, rule.name), output),
      input, h('p', { class: 'small', id: `why-${rule.key}` }, rule.why));
  });
  draw();
  return h('section', { 'aria-labelledby': 'title' },
    h('div', { 'aria-live': 'polite' }, heading),
    h('p', { class: 'lede' }, `The generator hides ${portfolio.accounts.filter((account) => account.planted.act).length} problems among ${portfolio.accounts.length} customers. Move a rule to see what it finds, what it misses and how many customers get a call for nothing.`),
    h('div', { class: 'tuning' },
      h('div', { class: 'rules' }, sliders,
        h('p', {}, 'An open complaint is always listed, so it has no setting.'),
        h('button', { type: 'button', class: 'button', onclick: () => { setRules({ ...DEFAULTS }); render(); main.querySelector('.rules .button').focus(); say('Default rules are back.'); } }, 'Use the default rules')),
      results));
}

function ruleResults(outcome) {
  const rule = RULES.find((item) => item.key === state.rule);
  const values = [];
  for (let value = rule.from; value <= rule.to; value += rule.step) values.push(value);
  const points = sweep(portfolio, state.settings, rule.key, values);
  const listed = outcome.caught.length + outcome.falseAlarms.length;
  const mistakes = [...outcome.missed.map((account) => [account, 'Missed']), ...outcome.falseAlarms.map((account) => [account, 'False alarm'])];
  const dismissed = [...state.decisions.values()].filter((decision) => decision.status === 'dismissed');
  return [
    h('p', { class: 'load' }, `${plural(listed, 'account')} in the queue, about ${oneDecimal(listed / OWNERS.length)} for each owner.`),
    h('section', {},
      h('h2', {}, `If only "${rule.name.toLowerCase()}" changed`),
      fitted((width) => tradeoffChart(points, state.settings[rule.key], rule.show, width), 'chart-tradeoff'),
      h('details', {}, h('summary', {}, 'Show the numbers'),
        h('table', {}, h('thead', {}, h('tr', {}, ['Setting', 'Caught', 'False alarms'].map((name) => h('th', { scope: 'col' }, name)))),
          h('tbody', {}, points.map((point) => h('tr', {}, h('td', {}, rule.say(point.value)), h('td', { class: 'num' }, String(point.caught)), h('td', { class: 'num' }, String(point.falseAlarms)))))))),
    h('section', {},
      h('h2', {}, 'What the rules get wrong'),
      mistakes.length ? h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Account', 'Mistake', 'What is really going on'].map((name) => h('th', { scope: 'col' }, name)))),
        h('tbody', {}, mistakes.map(([account, kind]) => h('tr', {},
          h('th', { scope: 'row' }, h('a', { href: `#/accounts/${account.id}` }, account.name)), h('td', {}, kind), h('td', {}, account.planted.notes.join('. '))))))) : h('p', {}, 'Nothing, with these settings and this set of customers.')),
    dismissed.length > 0 && h('section', {},
      h('h2', {}, 'What the team told us'),
      h('p', {}, `${plural(dismissed.length, 'alert')} closed as not a problem in this session.`),
      h('ul', {}, dismissed.map((decision) => h('li', {}, `${decision.reasons.map((key) => REASONS[key]).join(', ')}: ${decision.why.toLowerCase()}`)))),
    h('p', { class: 'small' }, 'These customers are invented and so are their problems. The numbers show how the rules trade off. They do not show how well the rules would work on real customers.'),
  ].filter(Boolean);
}

render();
