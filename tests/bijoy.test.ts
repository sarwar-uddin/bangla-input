import { describe, expect, it } from 'vitest';
import { bijoyToUnicode, looksLikeBijoy } from '../src/bijoy';

// Bijoy (SutonnyMJ) strings as a Bijoy-keyboard user would type them, with the Unicode they
// render as in that font.
const sentences: [bijoy: string, unicode: string][] = [
  ['Avwg evsjvq Mvb MvB|', 'আমি বাংলায় গান গাই।'],
  ['evsjv‡`‡ki ivRavbx XvKv|', 'বাংলাদেশের রাজধানী ঢাকা।'],
  ['cÖavbgš¿x AvR msm‡` e³e¨ †`‡eb|', 'প্রধানমন্ত্রী আজ সংসদে বক্তব্য দেবেন।'],
  ['wbe©vPb Kwgkb AvMvgx mßv‡n Zdwmj †NvlYv Ki‡e|', 'নির্বাচন কমিশন আগামী সপ্তাহে তফসিল ঘোষণা করবে।'],
  [
    'eZ©gvb A_©‰bwZK cwiw¯’wZ‡Z g~j¨ùxwZ wbqš¿Y Ri“wi|',
    'বর্তমান অর্থনৈতিক পরিস্থিতিতে মূল্যস্ফীতি নিয়ন্ত্রণ জরুরি।',
  ],
  ['wk¶v_©xiv cix¶vi djvd‡ji A‡c¶vq i‡q‡Q|', 'শিক্ষার্থীরা পরীক্ষার ফলাফলের অপেক্ষায় রয়েছে।'],
  ['‡KŠkjMZ Kvi‡Y wm×vš—wU ¯’wMZ ivLv n‡q‡Q|', 'কৌশলগত কারণে সিদ্ধান্তটি স্থগিত রাখা হয়েছে।'],
  [
    'PÆMÖvg e›`‡i 2025 mv‡j 32 jvL Kb‡UBbvi IVvbvgv K‡i‡Q|',
    'চট্টগ্রাম বন্দরে ২০২৫ সালে ৩২ লাখ কনটেইনার ওঠানামা করেছে।',
  ],
  [
    'i¨ve Rvwb‡q‡Q, Awfhv‡b Pvu`vevR P‡µi wZb m`m¨ ‡MÖßvi n‡q‡Q|',
    'র‍্যাব জানিয়েছে, অভিযানে চাঁদাবাজ চক্রের তিন সদস্য গ্রেপ্তার হয়েছে।',
  ],
];

describe('bijoyToUnicode', () => {
  it.each(sentences)('converts %s', (bijoy, unicode) => {
    expect(bijoyToUnicode(bijoy)).toBe(unicode.normalize('NFC'));
  });

  it('moves the reph in front of its cluster, past trailing vowel signs', () => {
    expect(bijoyToUnicode('ag©')).toBe('ধর্ম');
    expect(bijoyToUnicode('agx©q')).toBe('ধর্মীয়'.normalize('NFC'));
    expect(bijoyToUnicode('Kvh©vjq')).toBe('কার্যালয়'.normalize('NFC'));
  });

  it('reorders pre-base vowel signs and composes o/au kars', () => {
    expect(bijoyToUnicode('‡KvU©')).toBe('কোর্ট');
    expect(bijoyToUnicode('†gvU')).toBe('মোট');
    expect(bijoyToUnicode('‡`Š‡o')).toBe('দৌড়ে'.normalize('NFC'));
    expect(bijoyToUnicode('‡cÖg')).toBe('প্রেম');
    expect(bijoyToUnicode('wKš‘')).toBe('কিন্তু');
  });

  it('maps digits, dari and Bijoy quotes', () => {
    expect(bijoyToUnicode('1971 mv‡j|')).toBe('১৯৭১ সালে।');
    expect(bijoyToUnicode('ÒevsjvÓ')).toBe('“বাংলা”');
    expect(bijoyToUnicode('mKvj 10t30')).toBe('সকাল ১০:৩০');
  });

  it('accepts text whose Windows-1252 punctuation arrived as C1 controls', () => {
    expect(bijoyToUnicode('\u0087KvU©')).toBe('কোর্ট');
  });

  it('leaves Unicode Bangla and empty input untouched', () => {
    expect(bijoyToUnicode('')).toBe('');
    expect(bijoyToUnicode('ঢাকা')).toBe('ঢাকা');
  });
});

describe('looksLikeBijoy', () => {
  it('spots Bijoy text but not English or Unicode Bangla', () => {
    expect(looksLikeBijoy('Avwg evsjvq Mvb MvB|')).toBe(true);
    expect(looksLikeBijoy('The minister spoke today.')).toBe(false);
    expect(looksLikeBijoy('আমি বাংলায় গান গাই')).toBe(false);
  });
});
