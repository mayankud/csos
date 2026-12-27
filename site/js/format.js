const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const LONG_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const day = (time) => SHORT_DATE.format(time);
export const longDay = (time) => LONG_DATE.format(time);
export const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const oneDecimal = (number) => String(Math.round(number * 10) / 10);
export const signedPercent = (ratio) => `${ratio > 0 ? '+' : ''}${Math.round(ratio * 100)}%`;
