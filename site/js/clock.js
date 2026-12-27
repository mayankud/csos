// Working time: Monday to Friday, 09:00 to 17:00 UTC. Public holidays are not modelled.
// Every time in this project is a UTC timestamp in milliseconds.

export const OPENS = 9;
export const CLOSES = 17;
export const HOURS_PER_DAY = CLOSES - OPENS;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const midnightOf = (time) => Math.floor(time / DAY) * DAY;

function isWorkday(midnight) {
  const weekday = new Date(midnight).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

// Working hours that pass between two moments.
export function workingHours(from, to) {
  let total = 0;
  for (let day = midnightOf(from); day < to; day += DAY) {
    if (!isWorkday(day)) continue;
    const start = Math.max(from, day + OPENS * HOUR);
    const end = Math.min(to, day + CLOSES * HOUR);
    if (end > start) total += end - start;
  }
  return total / HOUR;
}

export const workingDays = (from, to) => workingHours(from, to) / HOURS_PER_DAY;

// The moment that is this many working hours after `from`. A negative number looks backwards.
export function addWorkingHours(from, hours) {
  const step = hours < 0 ? -1 : 1;
  let left = Math.abs(hours) * HOUR;
  for (let day = midnightOf(from); ; day += step * DAY) {
    if (!isWorkday(day)) continue;
    const opens = day + OPENS * HOUR;
    const closes = day + CLOSES * HOUR;
    const start = step > 0 ? Math.max(from, opens) : opens;
    const end = step > 0 ? closes : Math.min(from, closes);
    const room = end - start;
    if (room <= 0) continue;
    if (left <= room) return step > 0 ? start + left : end - left;
    left -= room;
  }
}

// Working hours a job has spent with us. The clock stops while we wait for the customer,
// so this adds up the stretches between pauses. Overlapping pauses are safe.
export function hoursWithUs(job, now) {
  const end = job.deliveredAt ?? now;
  let cursor = job.createdAt;
  let hours = 0;
  for (const pause of [...job.pauses].sort((a, b) => a.from - b.from)) {
    if (pause.from > cursor) hours += workingHours(cursor, Math.min(pause.from, end));
    cursor = Math.max(cursor, pause.to ?? end);
  }
  return hours + workingHours(cursor, end);
}
