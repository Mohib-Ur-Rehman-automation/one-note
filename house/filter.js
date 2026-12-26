// The word filter. Every line from a stranger goes through it before anyone else can see it,
// and so does everything the AI writes before it is shown on the page.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { LINE_LENGTH, tidy } from './house.js';

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const LINK = /(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|dev|co|pk|uk|ru|xyz|me|gg|ly|link|site|info|shop|online|store|club|live|tv|cc|ai|tk|biz|de|fr|eu|us|tech|cloud|page|space|fun)\b|\bdot com\b|\S@\S)/i;
const LONG_NUMBER = /(\d[\s().-]?){7,}/; // a phone or card number, not a 4-digit code

// The obscenity package only knows English. These are the commonest insults in a few other languages,
// written in Latin letters, and a few things nobody should read on a stranger's stick.
const MORE = new RegExp(`(?<!\\p{L})(${[
  '(bh?eh?a?i?n|madh?a?e?r)[\\s-]?ch?h?o+d\\p{L}*', 'chu+t[iy]+y?a\\p{L}*', 'ga+ndu+', 'bh?o+sdi\\p{L}*', 'randi', 'l[ao]u?[wv]?da', 'lund', 'haramza+d\\p{L}*', 'harami', 'kanjar\\p{L}*',
  'put[ao]s?', 'mierda', 'pendej[ao]s?', 'cabr[oó]n\\p{L}*', 'putain', 'salope', 'connard', 'merde', 'schei(ss|ß)e?', 'arschloch', 'fotze', 'hure',
  'hitler', 'nazis?', 'kys', '(kill|hang|shoot) (yo)?ur ?self', 'go die',
].join('|')})(?!\\p{L})`, 'iu');

// Also catches words spelled out with dots or spaces between single letters.
const joined = (text) => text.replace(/(?<=\b\w)[\W_]+(?=\w\b)/g, '');
const rude = (text) => [text, joined(text)].some((t) => matcher.hasMatch(t) || MORE.test(t));

const known = new Map(); // the page shows the same lines again and again, so each is read once
const look = (text) => !rude(text) && !LINK.test(text) && !LONG_NUMBER.test(text);
export function isClean(text) {
  if (!known.has(text)) {
    if (known.size > 5000) known.clear();
    known.set(text, look(text));
  }
  return known.get(text);
}

// Checks a stranger's line. Gives { line } or { problem } in plain words.
export function checkLine(raw) {
  if (typeof raw !== 'string') return { problem: 'Write a line first.' };
  if (/[\r\n\u2028\u2029]/.test(raw.trim())) return { problem: 'One line only.' };
  if ([...raw.trim()].length > LINE_LENGTH) return { problem: `Keep it to ${LINE_LENGTH} letters.` };
  const line = tidy(raw);
  if (!/[\p{L}\p{N}]/u.test(line)) return { problem: 'Write a line first.' };
  if (LINK.test(line)) return { problem: 'No links or addresses, please.' };
  if (LONG_NUMBER.test(line)) return { problem: 'No long numbers, please.' };
  if (rude(line)) return { problem: 'That line has a word I can\u2019t cut into wood. Try another.' };
  return { line };
}

export const shown = (text) => (text && !isClean(text) ? '(a line the page can\u2019t show)' : text);
