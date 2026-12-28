// The word filter. Every line from a stranger goes through it before anyone else can see it,
// and so does everything the AI writes before it is shown on the page. The words themselves are in words.js.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { LINE_LENGTH, tidy } from './house.js';
import { DOG, ENGLISH, OTHERS, ROMAN, URDU } from './words.js';

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const LINK = /(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|dev|co|pk|uk|ru|xyz|me|gg|ly|link|site|info|shop|online|store|club|live|tv|cc|ai|tk|biz|de|fr|eu|us|tech|cloud|page|space|fun)\b|\bdot com\b|\S@\S)/i;
const LONG_NUMBER = /(\d[\s().-]?){7,}/; // a phone or card number, not a 4-digit code

// --- One spelling for each letter ---

const table = (from, to) => Object.fromEntries([...from].map((c, i) => [c, to[i] ?? '']));
// Arabic keyboards write some Urdu letters with another sign. The last one only stretches a word, and goes.
const SAME = table('\u064A\u0649\u0643\u0647\u0629\u06C3\u0671\u0640', '\u06CC\u06CC\u06A9\u06C1\u06C1\u06C1\u0627');
// Cyrillic and Greek letters that look Latin.
const TWINS = table('\u0430\u0435\u043E\u0440\u0441\u0443\u0445\u0456\u043A\u0442\u043C\u043D\u0432\u0455\u0501\u03B1\u03BF\u03B5\u03B9\u03BA\u03C4\u03C5\u0131', 'aeopcyxiktmhbsdaoeiktui');
const swap = (text, letters) => text.replace(/./gsu, (c) => letters[c] ?? c);
const bare = (text) => swap(text.normalize('NFKD').replace(/\u0627\u0653/g, '\u0622').replace(/[\p{M}\p{Cf}]/gu, ''), SAME); // \u0622 stays: a potato is not an owl
const plain = (text) => swap(bare(text).toLowerCase(), TWINS).replace(/([\u0600-\u06FF])\1{2,}/g, '$1');

// "k1tt3n": digits and signs that stand for letters, only inside a word.
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const unleet = (t) => t.replace(/[a-z\d@$!]*[a-z][a-z\d@$!]*/g, (w) => w.replace(/[\d@$!](?=.*[a-z])|(?<=[a-z].*)[\d@$]/g, (c) => LEET[c] ?? c));
// "k u t t a" and "k.u.t.t.a": three single letters or more. "kut-ta": signs inside a word.
const joined = (t) => t.replace(/(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}]+\p{L}(?![\p{L}\p{N}])){2,}/gu, (w) => w.replace(/[^\p{L}]/gu, ''));
const closed = (t) => t.replace(/(?<=\p{L})[^\p{L}\p{N}\s]+(?=\p{L})/gu, '');

// --- The words ---

// A Latin letter may be stretched, and two of them ask for two or more. Letters in [ ] and in \p{L} are left alone.
const stretch = (p) => p.replace(/\\p\{L\}|\[[^\]]*\]|([a-z])([?+]?)/g, (all, c, how) => (c ? c + (how === '?' ? '*' : '+') : all));
const any = (list) => `(?:${list.join('|')})`;
const latin = (list) => stretch(any(list));
const urdu = (list) => bare(any(list));
const whole = (p) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, 'u');

const NEVER = [latin([...ENGLISH.never, ...OTHERS, ...ROMAN.never]), urdu(URDU.never)].map(whole);

const EN = latin(ENGLISH.atYou);
const RO = latin(ROMAN.atYou);
const UR = urdu(URDU.atYou);
const more = (...w) => `(?: (?:${w.join('|')}))*`;
const VERY = more('all', 'both', 'just', 'really', 'so', 'very', 'such', 'a', 'an', 'the', 'big', 'fat', 'old', 'little', 'still', 'always', 'absolute', 'complete', 'total', 'utter', 'one', 'most', 'bloody', 'damn', 'fucking');
const BOHAT = more('sab', 'saa?re', 'boh?[ao]t', 'bah?[ou]t', 'buhat', 'bht', 'kitn[aei]', 'itn[aei]', 'ek', 'aik', 'to', 'bhi', 'hi', 'sach', 'bilkul', 'asal', 'waqai', 'log', 'kya', 'bar[aei]', 'sirf', 'pur[aei]');
const BAHUT = more('سب', 'سارے', 'بہت', 'کتن[اےی]', 'اتن[اےی]', 'ایک', 'تو', 'بھی', 'ہی', 'سچ', 'بالکل', 'اصل', 'واقعی', 'لوگ', 'کیا', 'بڑ[اےی]', 'صرف', 'پور[اےی]');
const NOUN = '(?: (?:hi|bhi|sa|insaa?n|aa?dmi|aurat|larka|larki|band[ae]|log|kahin (?:ka|ke|ki)))?';
const ISM = '(?: (?:ہی|بھی|سا|انسان|[اآ]دمی|عورت|لڑکا|لڑکی|بندہ|بندے|لوگ))?';
// "ho" is "you are", but "ho jaoge" is "you will become".
const HO = '(?: (?:ho|hai|hain|hein|h|he|hy)(?! ?(?:j|g[aeiy]|ch|rah|rh|kar|kr))|$)';
const HAI = '(?: (?:ہو|ہے|ہیں)(?! ?(?:ج|گ|چ|رہ|کر))|$)';
const ALONE = /^(?:dogs?|donkeys?|monkeys?|animals?|pigs?|trash|garbage|filthy?|cheap|creep|sal[ae]y?|gand[aei]|janwar|جانور|گند[اےی]|سال[اے])$/u;
const FAITH = '(?:allah|khuda|quraa?n|koran|nabi|ras(?:oo|u)l|prophet|m[ou]hamm?[ae]d|jesus|bible|islam|muslims?|hindus?|christians?|jews?|sikhs?|shias?|sunnis?|ahmadis?|اللہ|خدا|قر[اآ]ن|نبی|رسول|محمد|اسلام|مسلمان|ہندو|عیسایی|یہودی|سکھ|شیعہ|سنی|احمدی)';
const AT_YOU = [
  // "You are so stupid", "you're a dog", "u r dumb", "your so ugly"
  `(?:(?:you|u|ya|yall)(?: all| guys)?(?: ?are| ?re| r)|(?:your|ur)(?= (?:a|an|so|such|really|very) ))${VERY} ${EN}`,
  '(?:your|ur) (?:stupid|dumb|ugly|pathetic|useless|worthless|disgusting)$',
  // "You fool". Not "it makes you stupid" or "can you fool it".
  `(?<!(?:make|makes|made|call|calls|called|keep|keeps) )(?:you|u) (?:stupid |dumb |ugly |fat |old |filthy )*${EN}$`,
  // "Tum pagal ho", "tu gadha hai", "pagal ho tum", "oye gadhe"
  `(?:tu|tum|tm|aa?p|toon|tusi)${BOHAT} ${RO}${NOUN}${HO}`,
  `${RO} (?:(?:ho|hai|h) (?:tu|tum|aa?p)|ho kya)$`,
  `(?:oye|oy|oi|abe|abay|abey|aby|hey)(?: oye)? (?:${EN}|${RO})`,
  // The same in Urdu script. A bare "to" in the middle of a line is mostly "then", so it counts only at the start.
  `(?:تم|[اآ]پ|(?<=^|(?:^|\\s)(?:اوے|ابے|اوی) )تو)${BAHUT} ${UR}${ISM}${HAI}`,
  `${UR} (?:(?:ہو|ہے) (?:تم|تو|[اآ]پ)|ہو کیا)$`,
  `(?:اوے|اویے|ابے|اوی) ${UR}`,
  // The same words about a faith or its people.
  `${FAITH}(?: (?:are|is|r|all|sab|saa?re|boh?at|a|an|so|very|سب|بہت))* (?:${EN}|${RO}|${UR})`,
].map(whole);
const ONLY = new RegExp(`^(?:${EN}|${RO}|${UR})$`, 'u');

const tidyWords = (t) => t.replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
const realDog = (t) => (DOG.real.test(t) && !DOG.someone.test(t) ? t.replace(DOG.words, ' ') : t);

function insult(text) {
  const t = plain(text);
  const ways = new Set([t, unleet(t), closed(t), joined(t), joined(unleet(t)), closed(unleet(t))]);
  return [...ways].some((way) => {
    const parts = way.split(/[.,;:!?()"\u060C\u061B\u061F\u06D4\u2026\u2013\u2014]+/).map(tidyWords).filter(Boolean);
    return [tidyWords(way), ...parts].map((p) => realDog(p).replace(/\s+/g, ' ').trim()).some((p) =>
      NEVER.some((r) => r.test(p)) || AT_YOU.some((r) => r.test(p)) || (ONLY.test(p) && !ALONE.test(p)));
  });
}

const rude = (text) => [text, joined(text)].some((t) => matcher.hasMatch(t)) || insult(text);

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
  // Also as it was typed, since tidy() turns hidden characters into spaces and could split a word.
  if (rude(line) || insult(raw)) return { problem: 'That line has a word I can\u2019t cut into wood. Try another.' };
  return { line };
}

export const shown = (text) => (text && !isClean(text) ? '(a line the page can\u2019t show)' : text);
