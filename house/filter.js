// The word filter. Every line from a stranger goes through it before anyone else can see it,
// and so does everything the AI writes before it is shown on the page.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { LINE_LENGTH, tidy } from './house.js';

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const LINK = /(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|dev|co|pk|uk|ru|xyz|me|gg|ly|link|site|info)\b|\S@\S)/i;
const LONG_NUMBER = /(\d[\s().-]?){7,}/; // a phone or card number, not a 4-digit code

// Also catches words spelled out with dots or spaces between single letters.
const joined = (text) => text.replace(/(?<=\b\w)[\W_]+(?=\w\b)/g, '');
const rude = (text) => matcher.hasMatch(text) || matcher.hasMatch(joined(text));

export const isClean = (text) => !rude(text) && !LINK.test(text) && !LONG_NUMBER.test(text);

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
