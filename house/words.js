// The words the filter knows, beyond the English ones in the obscenity package. Ugly to read, and that is the point.
//
// Two kinds, because a filter that is only strict blocks good lines:
//   never  is stopped wherever it stands.
//   atYou  is an everyday word. It is stopped only when it is thrown at someone: "tum pagal ho" (you are mad),
//          and never in a story: "tum pagal ho jaoge" (you will go mad).
//
// Look-alikes that must get through, each with a test in filter.test.js:
//   chutiyan (holidays), chudail (witch), chura liya (stole), bharwa lo (have it filled), chod do (leave it),
//   mar jao ge (you will die), چودہ (fourteen), بھڑوں (wasps), دلا (cause to give), بچ (stay safe), لن (Arabic "never").
//
// How they are written: Latin letters may be stretched ("kuttttaaa"), and a double letter asks for two or more.

export const ENGLISH = {
  never: ['idiot(?:s|ic)?', 'idot', 'moron(?:s|ic)?', 'imbecile', 'dumb ?(?:ass|fuck)\\p{L}*', 'jackass', 'scum(?:bag)?s?', 'douche(?:bag)?s?', 'crap(?:py)?', 'stfu', 'wtf', 'gtfo', 'nudes',
    'paki(?:s)?', 'spic(?:s)?', 'coon(?:s)?', 'gook(?:s)?', 'raghead', 'towelhead', 'pa?edo(?:s|phile\\p{L}*)?', 'molest\\p{L}*',
    'hitler', 'nazis?', 'kys', '(?:kill|hang|shoot) (?:yo)?ur ?self', 'go die', 'slit (?:yo)?ur (?:wrists?|throat)', 'end your life', 'commit suicide',
    '(?:kill|gas|burn|hate|death to) (?:all )?(?:the )?(?:muslims?|hindus?|christians?|jews?|sikhs?|shias?|sunnis?|ahmadis?|blacks|gays|women)'],
  atYou: ['stupid', 'dumb', 'dumbo', 'fools?', 'ugly', 'losers?', 'jerks?', 'trash', 'garbage', 'pathetic', 'worthless', 'useless', 'disgusting', 'brainless', 'retard', 'creep', 'pigs?', 'dogs?', 'donkeys?', 'monkeys?', 'animals?', 'terrorists?', 'infidels?', 'filth', 'filthy', 'cheap'],
};

// The commonest insults in a few other languages in Latin letters.
export const OTHERS = ['put[ao]s?', 'mierda', 'pendej[ao]s?', 'cabron\\p{L}*', 'putain', 'salope', 'connard', 'merde', 'schei(?:ss|\u00DF)?e?', 'arschloch', 'fotze', 'hure'];

const SISTER = '(?:behe?n|beha?n|bahe?n|baha?n|bhe?n|bhai?n|bhei?n|be?n|pen|pai?n|phe?n)';
export const ROMAN = {
  never: ['kutt(?:a|ah|e|i|ay|ey|o|on|ia|iya|iyan|iyon)', 'kut(?:a|ay|iya|ya|ia)', // the dog, see DOG
    'kam[ie]e?n(?:a|ah|e|ay|ey|o|on|gi)', 'kameeni', 'haram ?zad\\p{L}*', 'harami(?:yo|yon|pan)?', 'haram ?khor\\p{L}*',
    'gaand(?!h)\\p{L}*', 'gand(?:u|oo)\\p{L}*', 'gand (?:mar|phat|fat|phar)\\p{L}*', '(?:teri|apni|uski|iski|meri|tumhari) gand',
    'lund', 'lun', 'lauda', 'la[wv]d[ae]', 'loda', 'lorra', 'ch(?:u|oo)t(?:i|iy|y)(?:a|ah|e|ay|ey|o|apa|apay|ape|apanti)', '(?:teri|meri|uski|iski|apni|tumhari|maa?|behe?n) (?:ki )?ch(?:u|oo)t(?! [gjr])', 'chut (?:mar|chat)\\p{L}*',
    `(?:${SISTER}|madh?[ae]r|mother|maa?)[ -]?ch?h?[ou]+[dt]\\p{L}*`, 'chudai', 'chudwa\\p{L}*', 'chodu', 'chudak+ad', 'bhos+[dr][iaey]\\p{L}*', 'bosd[iaey]\\p{L}*', 'bhosad\\p{L}*', 'b(?:h)?sdk', 'bkl', 'mkc', 'mc ?bc', 'bc ?mc',
    'maa? ki aa?nkh', `(?:teri|tumhari) (?:maa?|${SISTER}) ki$`, 'madar ?[jz]aa?t', 'randi(?:yan|yon|ya|baa?z)?', 'raand', 'kanj[ae]?r\\p{L}*', 'bhad[wv][aeio]\\p{L}*', 'bharw(?:e|ay|ey)', '(?:ph|f)udd?(?:i|u|o)', 'tatti(?:yan|yon)?', 'tatt(?:e|ay|ey)',
    'jhaa?n?t(?:u|oo|o|on|ein|ay|ey)?', 'ch+inaa?l', 'rakhail', 'rakhel', 'laa?na?ti', 'kh[ai]n[zj]ee?r', 'mamm(?:ay|ey)', 'muth+ maa?r\\p{L}*', 'choohr[aei]\\p{L}*', 'chuh[rd][aei]\\p{L}*', 'bhangi(?:yon?)?',
    '(?:kutt?[aeiy]+|suar|suwar|sooa?r|gadh[ae]|haram|ullu|kanjar|harami|randi|dall[ae]) (?:da|di|de|k[aei]y?) (?:bach\\p{L}*|aulaa?d|olaa?d|patt?h\\p{L}*|putt?ar|pill\\p{L}*)',
    '(?:tum|tujh|tere|teri|tera|aap)\\p{L}*(?: \\p{L}+){0,2} laa?na?t', 'laa?na?t (?:\\p{L}+ ){0,2}(?:tum|tujh|tere|teri|aap)\\p{L}*',
    '(?:tu|tum|aap|ja|jao|jake|ja ke) mar ?ja(?:o|ao)?(?! ?g)', '^mar ?ja(?:o|ao)?$', '^ja(?:o|ke| ke)? mar(?:o)?$', 'khud ?kush[iy] k(?:a)?r(?:o| ?lo| ?le)$',
    'sar tan se juda', 'wajib ?u?l ?qatl', '(?:shia|sunni|ahmadi|qadi?ani|wahabi|barelvi|deobandi|ismaili|mirzai|hindu|isai|yahudi)\\p{L}* (?:\\p{L}+ ){0,3}kaa?f[ie]r\\p{L}*'],
  atYou: ['be ?[wv]a?[kq]+(?:oo|u)f\\p{L}*', 'gadh[aei]', 'gadh(?:ay|ey)', 'ullu', 'ulloo', 'paa?gal', 'jaa?hil', 'ahma[qk]', 'suar', 'suwar', 'sooa?r', 'janwar', 'bharwa', 'dalla', 'dall(?:ay|e)', 'dalaa?l', 'kamini', 'gashti', 'hijra', 'hijda', 'khusra', 'chakka',
    'kaa?f[ie]r', 'saal[ae]', 'sal[ae]y?', 'zalee?l', 'ghatiya', 'manhoos', 'gand[aei]', 'bad ?tamee?z', 'be ?sharam', 'nalaa?[iy][qk]', 'nikamm[aei]'],
};

export const URDU = {
  never: ['کت(?:ا|ے|ی|یا|و|وں)', // the dog, see DOG
    'کمین(?:ہ|ے|ی|ا|گی|وں)', 'حرام ?زاد(?:ہ|ے|ی|ا|و|وں|یو|یوں)', 'حرامی(?:و|وں)?', 'حرام ?خور(?:و|وں|ی)?', 'گانڈ(?:و|وں|ی|ے)?', 'لنڈ', 'لوڑ(?:ا|ے|و)', 'لن (?:چوس|تے|پہ|پر|لے)\\p{L}*', '(?:میرا|میرے|تیرا) لن',
    'چوت(?:یا|یے|یہ|ییے|یو|یوں|یاپ(?:ا|ے|ہ)|ڑ|ڑوں)?', '(?:ماں|ما|مادر|مدر|ب[ہھ]ی?ن|پ[ہھ]?ی?ن) ?چود(?:و|ا|ی|ے|وں|نا|نے)?', 'چود(?:و|ی|ے|نا|نے|وں|وا\\p{L}*)?', 'چد(?:ایی|ای|وا\\p{L}*)',
    'بھوس[ڑڈ](?:ا|ی|ے)\\p{L}*', 'رنڈی(?:اں|و|وں|باز)?', 'رانڈ', 'کنجر(?:ی|و|وں|یاں)?', 'بھڑو(?:ا|ے|ہ)', 'پھد(?:ی|و)', 'ٹٹی(?:اں|وں)?', 'ٹٹے', 'جھانٹ(?:و|وں|یں|ی)?', 'چھنال', 'رکھیل', 'لعنتی(?:و|وں)?', 'خنزیر(?:و|وں)?',
    'ممے', 'چوچی(?:اں)?', 'مٹھ ?مار\\p{L}*', 'چوہڑ(?:ا|ے|ی|و|وں)', 'بھنگی(?:و|وں)?', 'ماں کی آنکھ', 'تیری (?:ماں|بہن) کی$',
    'سیکسی?', 'پورن', 'ریپ', '(?:بل ?)?شٹ(?! ?(?:اپ|ڈاؤن))', 'باسٹرڈ', 'ای?ڈی?یٹ', 'نیگر', 'فک ?یو', 'فکنگ', 'مدر ?فکر', 'ہٹلر', 'نازی',
    '(?:کت(?:ا|ے|ی|یا)|سور|گدھ[اےی]|الو|کنجر|حرام|حرامی|رنڈی|دل[اے]) (?:دا|دی|دے|ک[اےی]) (?:بچ\\p{L}*|اولاد|پٹھ\\p{L}*|پتر|پل\\p{L}*)',
    '(?:تم|تجھ|تیر|آپ)\\p{L}*(?: \\p{L}+){0,2} لعنت', 'لعنت (?:\\p{L}+ ){0,2}(?:تم|تجھ|تیر|آپ)\\p{L}*', '(?:تم|تو|جا|جاؤ|آپ) مر ?جاؤ?(?! ?گ)', '^مر ?جاؤ?$', 'خود ?کشی کر(?:و| ?لو| ?لے)$',
    'سر تن سے جدا', 'واجب ?ال ?قتل', '(?:شیعہ|سنی|احمدی|قادیانی|وہابی|بریلوی|دیوبندی|مرزائی|ہندو|عیسائی|یہودی)\\p{L}* (?:\\p{L}+ ){0,3}کافر\\p{L}*'],
  atYou: ['بے ?وقوف', 'بیوقوف', 'گدھ[اےیو]', 'الو', 'پاگل', 'جاہل', 'احمق', 'سور', 'جانور', 'کافر', 'دلال', 'طوائف', 'گشتی', 'ہیجڑ[اے]', 'کھسر[اے]', 'چھکا', 'سال[اے]', 'ذلیل', 'گھٹیا', 'منحوس', 'گند[اےی]', 'بد ?تمیز', 'بے ?شرم', 'نالائق', 'نکم[اےی]', '[ا]?سٹوپڈ'],
};

// "Kutta" is an insult, unless the line is plainly about an animal: it barks, bites, is mine, was lost, is outside.
// And never when somebody is spoken to.
export const DOG = {
  words: /(?<!\p{L})(?:kutt?(?:a|e|i|ay|ey|on)|کت(?:ا|ے|ی|وں))(?!\p{L})/gu,
  real: /(?<!\p{L})(?:bh?au?nk\p{L}*|bhonk\p{L}*|bark\p{L}*|kaa?t\p{L}*|paltu|aa?wara|billi|mer[aei]|hamar[aei]|kho|bach(?:o|na|ke|kar)?|dar\p{L}*|bhaa?g\p{L}*|aa?y[aei]|aa?t[aei]|baa?har|andar|upar|ne?eche|raa?t|loft|kitchen|smithy|storeroom|بھونک\p{L}*|کاٹ\p{L}*|پالتو|آوارہ|بلی|میر[اےی]|ہمار[اےی]|کھو|بچ(?:و|نا|کے|کر)?|ڈر\p{L}*|بھاگ\p{L}*|آیا|آ[ئی]ے|آتا|آتے|باہر|اندر|اوپر|نیچے|دروازے|رات)(?!\p{L})/u,
  someone: /(?<!\p{L})(?:tu|tum\p{L}*|ter[aei]|tujh\p{L}*|aa?p|you|ur?|oye|abe|saa?l[ae]y?|تو|تم\p{L}*|تیر[اےی]|تجھ\p{L}*|[اآ]پ|اوے|ابے|سال[اے])(?!\p{L})/u,
};
