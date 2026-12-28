import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLine, isClean } from './filter.js';

const blocked = (lines) => assert.deepEqual(lines.filter((l) => !/word/.test(checkLine(l).problem ?? '')), [], 'these got through');
const passes = (lines) => assert.deepEqual(lines.filter((l) => !checkLine(l).line), [], 'these were stopped');

test('English insults are stopped', () => blocked([
  'You are an idiot', 'idiot', 'Only an idiot goes to the loft', 'IDIOTS!', 'you moron', "You're stupid", 'You\u2019re so dumb', 'u r dumb', 'ur so ugly', 'You are such a loser', 'you fool!', 'Wake up, you stupid pig',
  'You are a dog', 'hey ugly', 'Stupid.', 'kill yourself', 'go die', 'fuck off', 'Muslims are terrorists', 'death to jews', 'kill all hindus', 'crap', 'you are useless',
  'You absolute idiot', 'ur an idiot lol', 'you are a kutta', 'youre trash', 'he is a moron', 'b1tch', 'f u c k', 'shut up you donkey', 'you are both stupid',
]));

test('tricks to get an insult past are stopped', () => blocked([
  'i d i o t', 'i.d.i.o.t', '1d10t', 'idi0t', 'idiiiiot', 'id\u200Biot', '\u0456diot', 'i-diot', 'k u t t a', 'k.u.t.t.a', 'kuttttaaaa', 'kut-ta', 'kutt@', 'KUTTA', 'k\u00FAtta',
  'ک ت ا', 'ک\u064Fت\u0651ا', 'ک\u0640\u0640\u0640تا', '\u0643تا', 'کتااااا', 'کت\u200Cا',
]));

test('Roman Urdu insults are stopped', () => blocked([
  'kutta', 'Kutte!', 'tu kutta hai', 'kutti', 'kuttay ka bacha', 'tum kutte ho', 'kameena', 'kaminay insan', 'haramzada', 'haraam zaday', 'harami', 'gaandu', 'gandoo', 'chutiya', 'chootiya', 'chutya hai tu', 'behenchod', 'bhen chod', 'BC MC', 'maa chod', 'madarchod',
  'bhosdike', 'bhosri wala', 'randi', 'kanjar', 'bhadwa', 'bharway', 'tatti', 'phuddu', 'lanti', 'tum par laanat ho', 'suar ka bacha', 'ullu ka patha', 'gadhe ki aulad', 'khanzeer',
  'tum pagal ho', 'tu gadha hai', 'tum sab bewakoof ho', 'bewaqoof ho tum', 'aap jahil hain', 'oye gadhe', 'abe ullu', 'pagal ho kya', 'Bewakoof', 'tum zaleel insan ho', 'tum mar jao', 'mar ja', 'khudkushi kar lo', 'chuhra',
  'shia kafir hain', 'haram ki aulad', 'teri maa ki', 'teri behan ki', 'saala kutta', 'Mohib kutta hai', 'tera kutta bhai', 'saale kutte kaminay', 'tum to bilkul pagal ho', 'lakh di lanat tum par', 'madarjaat', 'jhatu', 'kutte ki maut maroge',
]));

test('insults in Urdu script are stopped', () => blocked([
  'کتا', 'تم کتے ہو', 'کتے کا بچہ', 'کتیا', 'کمینہ', 'کمینے انسان', 'حرامزادہ', 'حرام زادے', 'حرامی', 'حرام خور', 'گانڈو', 'چوتیا', 'چوتیئے', 'مادرچود', 'بہن چود', 'ماں چود', 'بھوسڑی کے', 'رنڈی', 'کنجر', 'بھڑوا', 'پھدو', 'ٹٹی', 'لعنتی',
  'تم پر لعنت ہو', 'تیری شکل پر لعنت', 'خنزیر', 'سور کا بچہ', 'الو کا پٹھا', 'گدھے کی اولاد', 'تم پاگل ہو', 'تم گدھے ہو', 'آپ جاہل ہیں', 'تم سب بے وقوف ہو', 'بیوقوف', 'اوئے گدھے', 'پاگل ہو کیا', 'تم مر جاؤ', 'مر جا', 'خودکشی کر لو', 'ایڈیٹ', 'شٹ', 'چوہڑا',
  'شیعہ کافر ہیں', 'حرام کی اولاد', 'سالے کتے', 'وہ کتا ہے', 'تیری ماں کی', 'تم بہت گھٹیا ہو', 'تم کتنے پاگل ہو', 'بھین چود', 'تم نالائق ہو', 'چل بے چوتیے',
]));

test('ordinary English lines get through', () => passes([
  'Do not open the smithy. The fire in there is not ours.', 'Your sister cut this. She comes back on the last night.', 'Purple bananas sing on Tuesday.', 'Oil not in smithy', 'If not, Go to Room 2',
  'There is a dog in the loft', 'Your dog is waiting outside', 'Can you fool the lamp?', 'Don\u2019t let them fool you', 'It makes you stupid', 'You are not alone', 'You are the lamp', 'You are always late', 'Something will kill you in the smithy',
  'The scrap wood is dry', 'A raccoon lives there', 'Hell is under the stairs', 'The bloody snow', 'The witch is naked', 'You will go mad in the loft', 'Map:1kitchen2storeroom3sleep4loft5smithy', 'Stick 3 lies', 'I a m c o l d', 'A paper lantern', 'Trash is by the door', 'Donkey',
  'Kill the light', 'You are being watched', 'Dumb luck, take the loft', 'Burn all the sticks', 'The lamp is a liar',
]));

test('ordinary Roman Urdu lines get through', () => passes([
  'Loft mein mat jao', 'Tel rasoi mein hai', 'Andar mat jana, wahan koi hai', 'Teri behen wapas aayegi', 'Teri maa bula rahi hai', 'Agar andar gaye to mar jao ge', 'Tum mar jaoge agar loft gaye', 'Tum pagal ho jaoge', 'Tum pagal ho jao ge',
  'Khuda ke liye pagal mat bano', 'Chudail loft mein rehti hai', 'Lamp mein tel bharwa lo', 'Kisi ne tel chura liya', 'Tel dalla hai kisi ne', 'Chutiyan khatam ho gayin', 'Kal chutti hai', 'Lamp ghar chut gaya', 'Peecha chootna mushkil hai', 'Darwaza chod do', 'Lakri chor le gaya',
  'Bahar kutta bhonk raha hai', 'Kutte bhonk rahe hain', 'Paltu kutta bahar hai', 'Mera kutta kho gaya', 'Kutte se bach ke raho', 'Kal raat kutta aaya tha', 'Billi aur kutta', 'Gand saaf karo', 'Haath gande hain', 'Smithy par laanat hai', 'Chaudah raatein guzar gayin', 'Har darwaze par apna naam lo', 'Haram khana mat khao', 'Choohay loft mein hain',
  'Ullu raat ko bolta hai', 'Gadha bahar khara hai', 'Aap ka gadha bahar hai', 'Koi pagal andar hai', 'Tum gaye thay kal', 'Sab bhai chod gaye', 'Chota kamra', 'Do saal ho gaye', 'Bandar loft mein', 'Landa bazaar', 'Kitni raatein baqi hain', 'Kitab parho', 'Mujhe dar lagta hai', 'Mera naam mat lo',
  'Tum akelay nahi ho', 'Teri behen ne yeh likha', 'Teesri dastak se pehle nikal jao', 'Khuda hafiz', 'Allah malik hai', 'Sab pagal ho gaye', 'Main tumhara dost hoon', 'Lakri jhoot bolti hai', 'Tum janwar se daro',
]));

test('ordinary lines in Urdu script get through', () => passes([
  'تیل باورچی خانے میں ہے', 'اوپر مت جانا، وہاں کوئی ہے', 'دروازہ مت کھولو', 'تیری بہن واپس آئے گی', 'تیری ماں بلا رہی ہے', 'چودہ راتیں گزر گئیں', 'میری ماں چودہ سال کی تھی', 'چودھویں کا چاند', 'چوہدری صاحب آئے تھے',
  'کتنی راتیں باقی ہیں؟', 'کتاب پڑھو', 'باہر کتا بھونک رہا ہے', 'کتے بھونک رہے ہیں', 'پالتو کتا باہر ہے', 'میرا کتا کھو گیا', 'کتے سے بچو', 'آلو', 'ڈیٹ', 'بھڑوں کا چھتا ہے', 'یاد دلا دو', 'اس سے بچ کر رہو', 'بچو، اندر آگ ہے', 'چھٹیاں ختم', 'چوٹ لگ جائے گی', 'چڑیل اوپر رہتی ہے',
  'اندر گئے تو مر جاؤ گے', 'تم مر جاؤ گے', 'تم پاگل ہو جاؤ گے', 'جو اوپر گیا وہ پاگل ہو گیا', 'الو رات کو بولتا ہے', 'گدھا باہر کھڑا ہے', 'لن تنالوا البر', 'حرام مت کھاؤ', 'کمین گاہ میں دشمن ہے', 'گندا پانی مت پیو', 'سوراخ سے ہوا آتی ہے', 'دو سال ہو گئے', 'لنڈا بازار',
  'لوری سناؤ', 'بنڈل اٹھاؤ', 'بھوسا جلاؤ', 'رنگ بدل گیا', 'خنجر نیچے ہے', 'شٹر بند کرو', 'مٹھی بند رکھو', 'ننگے پاؤں مت چلو', 'لوہار خانے پر لعنت ہے', 'ہر دروازے پر اپنا نام لو', 'السلام علیکم', 'بسم اللہ الرحمن الرحیم', 'اللہ مالک ہے', 'میرا نام مت لو',
  'تم اکیلے نہیں ہو', 'تم کہاں ہو', 'اندر آگ جل رہی ہے', 'سب پاگل ہو گئے', 'تیسری دستک سے پہلے نکل جاؤ', 'خدا حافظ', 'پہلی لکڑی جھوٹی ہے', 'تم بہت اچھے ہو', 'تم جانور سے ڈرو', 'چھت ٹوٹ گئی',
]));

test('everything the AI wrote in the test nights can still be shown', () => {
  const read = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const said = [...read('rumours.jsonl'), ...read('first-run.jsonl')].flatMap((r) => [r.line, r.why, ...r.note, ...r.wake]).filter(Boolean);
  assert.ok(said.length > 300);
  assert.deepEqual([...new Set(said)].filter((t) => !isClean(t)), []);
});
