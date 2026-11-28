import { beforeAll, describe, expect, it } from 'vitest';
import { autocorrectFor } from '../src/autocorrect';
import { createPhoneticEngine, loadBuiltinWords } from '../src/dictionary';
import { createLocalLearnStore, createMemoryLearnStore } from '../src/learn';
import {
  buildDictionary,
  dictionaryVariants,
  MAX_CANDIDATES,
  rankCandidates,
  wordWeight,
  type PhoneticDictionary,
} from '../src/suggest';
import { curatedWords } from '../src/words';

const nfc = (s: string) => s.normalize('NFC');
let dict: PhoneticDictionary;

beforeAll(() => {
  dict = buildDictionary(curatedWords());
});

/** An in-memory stand-in for localStorage. */
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('curated dictionary', () => {
  it('has a few thousand unique, valid Bangla words', () => {
    expect(dict.size).toBeGreaterThanOrEqual(3000);
    for (const [w] of curatedWords()) expect(w).toMatch(/^[ঀ-৿‌‍]+$/);
  });

  it('includes the core news vocabulary', () => {
    for (const w of [
      'সরকার',
      'প্রধানমন্ত্রী',
      'নির্বাচন',
      'উপদেষ্টা',
      'বিশ্ববিদ্যালয়',
      'শিক্ষার্থী',
      'রাষ্ট্র',
      'ঢাকা',
      'বাংলাদেশ',
    ])
      expect(wordWeight(dict, w)).toBeGreaterThan(0);
  });

  it('adds up the weight of repeated words and ignores junk', () => {
    const d = buildDictionary([
      ['ঢাকা', 2],
      ['ঢাকা', 3],
      ['dhaka', 5],
      ['', 1],
      ['খবর', 0],
    ]);
    expect(d.size).toBe(1);
    expect(wordWeight(d, 'ঢাকা')).toBe(5);
    expect(wordWeight(d, 'খবর')).toBe(0);
  });
});

describe('phonetic variants ranked by the dictionary', () => {
  it.each([
    // Loose, everyday romanizations: missing o, i/ī, s/sh/ṣ, t/ṭ, n/ṇ, ch/c ...
    ['sorkar', 'সরকার'],
    ['sorokar', 'সরকার'],
    ['shorkar', 'সরকার'],
    ['prodhanmontri', 'প্রধানমন্ত্রী'],
    ['prodhanomontrI', 'প্রধানমন্ত্রী'],
    ['nirbachon', 'নির্বাচন'],
    ['nirbacon', 'নির্বাচন'],
    ['upodeshta', 'উপদেষ্টা'],
    ['upodeShTa', 'উপদেষ্টা'],
    ['bishwobidyaloy', 'বিশ্ববিদ্যালয়'],
    ['shikkharthi', 'শিক্ষার্থী'],
    ['rashtro', 'রাষ্ট্র'],
    ['raShTro', 'রাষ্ট্র'],
    ['dhaka', 'ঢাকা'],
    ['Dhaka', 'ঢাকা'],
    ['bangladesh', 'বাংলাদেশ'],
    ['montronaloy', 'মন্ত্রণালয়'],
    ['manush', 'মানুষ'],
    ['bari', 'বাড়ি'],
    ['hoe', 'হয়ে'],
    ['somoy', 'সময়'],
    ['ovijog', 'অভিযোগ'],
    ['abhijog', 'অভিযোগ'],
    ['orthoniti', 'অর্থনীতি'],
    ['bidyut', 'বিদ্যুৎ'],
  ])('%s → %s first', (latin, word) => {
    expect(rankCandidates(latin, { dict })[0]).toBe(nfc(word));
  });

  it('reads inflections on top of dictionary words', () => {
    expect(rankCandidates('dhakay', { dict })[0]).toBe(nfc('ঢাকায়'));
    expect(rankCandidates('nirbachoner', { dict })[0]).toBe(nfc('নির্বাচনের'));
    expect(rankCandidates('shikkharthider', { dict })[0]).toBe(nfc('শিক্ষার্থীদের'));
    expect(rankCandidates('upodeshtar', { dict })[0]).toBe(nfc('উপদেষ্টার'));
  });

  it('keeps the strict conversion first when it is a word itself', () => {
    expect(rankCandidates('ki', { dict }).slice(0, 2)).toEqual(['কি', 'কী']);
  });

  it('lists the strict conversion after the dictionary words, and always includes it', () => {
    const list = rankCandidates('sorkar', { dict });
    expect(list[0]).toBe('সরকার');
    expect(list.at(-1)).toBe(nfc('সর্কার'));
    expect(rankCandidates('xyzzyqq', { dict })).toEqual([
      nfc(rankCandidates('xyzzyqq', { dict: null })[0]!),
    ]);
  });

  it('ranks by frequency', () => {
    const rare = buildDictionary([
      ['বাড়ি', 1],
      ['বারি', 1000],
    ]);
    expect(rankCandidates('bari', { dict: rare }).slice(0, 2)).toEqual(['বারি', nfc('বাড়ি')]);
    const common = buildDictionary([
      ['বাড়ি', 1000],
      ['বারি', 1],
    ]);
    expect(rankCandidates('bari', { dict: common }).slice(0, 2)).toEqual([nfc('বাড়ি'), 'বারি']);
  });

  it('stays bounded: few candidates, fast even on pathological input', () => {
    for (const latin of ['s', 'sorkar', 'aaaaaaaaaaaaaaaaaaaa', 'ssssssssssssssssssssssssssssss'])
      expect(rankCandidates(latin, { dict }).length).toBeLessThanOrEqual(MAX_CANDIDATES);
    const t = performance.now();
    dictionaryVariants('sssssssssssssssssssssssssssssss', dict);
    dictionaryVariants('aiaiaiaiaiaiaiaiaiaiaiaiaiaiaia', dict);
    expect(performance.now() - t).toBeLessThan(100);
    expect(dictionaryVariants('x'.repeat(200), dict)).toEqual([]);
  });

  it('generates candidates in well under 5 ms per keystroke', () => {
    const words = [
      'sorkar',
      'prodhanmontri',
      'nirbachon',
      'upodeshta',
      'bishwobidyaloy',
      'shikkharthider',
      'rashtro',
      'bangladesh',
      'montronaloy',
      'orthonoitik',
    ];
    const prefixes = words.flatMap((w) => [...w].map((_, i) => w.slice(0, i + 1)));
    for (const p of prefixes) rankCandidates(p, { dict }); // warm up
    const t = performance.now();
    for (let r = 0; r < 5; r++) for (const p of prefixes) rankCandidates(p, { dict });
    expect((performance.now() - t) / (prefixes.length * 5)).toBeLessThan(5);
  });
});

describe('autocorrect', () => {
  it('maps English-style romanizations to the standard spelling', () => {
    expect(autocorrectFor('bangladesh')).toBe('বাংলাদেশ');
    expect(autocorrectFor('Dhaka')).toBe('ঢাকা');
    expect(autocorrectFor('police')).toBe('পুলিশ');
    expect(autocorrectFor('constructor')).toBeNull();
    expect(autocorrectFor('sorkar')).toBeNull();
  });

  it('puts the autocorrect spelling first, even without a dictionary', () => {
    expect(rankCandidates('chittagong', { dict: null })[0]).toBe('চট্টগ্রাম');
    expect(rankCandidates('dhaka', { dict: null })).toEqual(['ঢাকা', 'ধাকা']);
  });
});

describe('learning the chosen candidate', () => {
  it('puts the learned word first', () => {
    expect(rankCandidates('bari', { dict, learned: 'বারি' })[0]).toBe('বারি');
  });

  it('persists choices to storage under the configured prefix and reads them back', () => {
    const store = memoryStorage();
    const prefix = 'my-app.phonetic';
    createLocalLearnStore({ prefix, storage: store }).set('bari', 'বারি');
    expect(JSON.parse(store.data.get('my-app.phonetic.learned')!)).toEqual({ bari: 'বারি' });
    const reloaded = createLocalLearnStore({ prefix, storage: store }); // a new page load
    expect(reloaded.get('bari')).toBe('বারি');
    expect(reloaded.get('sorkar')).toBeNull();
    expect(createLocalLearnStore({ storage: store }).get('bari')).toBeNull(); // other prefix
  });

  it('survives corrupt or missing storage', () => {
    const store = memoryStorage();
    store.data.set('bangla-input.learned', '{not json');
    expect(createLocalLearnStore({ storage: store }).get('bari')).toBeNull();
    const none = createLocalLearnStore({ storage: null });
    none.set('bari', 'বারি');
    expect(none.get('bari')).toBe('বারি');
  });

  it('caps the number of entries, dropping the oldest', () => {
    const mem = createMemoryLearnStore(2);
    mem.set('a', 'আ');
    mem.set('b', 'ব');
    mem.set('a', 'অ'); // refreshes a
    mem.set('c', 'ক');
    expect(mem.get('b')).toBeNull();
    expect(mem.get('a')).toBe('অ');
    expect(mem.get('c')).toBe('ক');
  });

  it('refreshes the live candidate list when a choice is learned', () => {
    const engine = createPhoneticEngine({ learn: createMemoryLearnStore() });
    engine.setDictionary(dict);
    expect(engine.getDictionary()).toBe(dict);
    expect(engine.candidates('bari')[0]).toBe(nfc('বাড়ি'));
    engine.learn('bari', 'বারি');
    expect(engine.candidates('bari')[0]).toBe('বারি');
    expect(engine.learned('bari')).toBe('বারি');
  });
});

describe('engine dictionary loading', () => {
  it('lazily loads the built-in list plus extra weighted sources', async () => {
    const engine = createPhoneticEngine({
      dictionary: {
        sources: [
          { load: async () => [['ঢাকাবাসী', 2]], weight: 8 },
          async () => {
            throw new Error('offline');
          },
        ],
      },
    });
    expect(engine.getDictionary()).toBeNull();
    // Without a dictionary: learned / autocorrect / strict only.
    expect(engine.candidates('bari')).toEqual(['বারি']);
    const loaded = await engine.loadDictionary();
    expect(engine.getDictionary()).toBe(loaded);
    expect(await engine.loadDictionary()).toBe(loaded); // once
    expect(wordWeight(loaded, 'ঢাকাবাসী')).toBe(16);
    expect(wordWeight(loaded, 'সরকার')).toBeGreaterThan(0);
    expect(engine.candidates('bari')[0]).toBe(nfc('বাড়ি'));
  });

  it('can leave the built-in list out or replace it', async () => {
    const none = createPhoneticEngine({ dictionary: { builtin: false } });
    expect((await none.loadDictionary()).size).toBe(0);
    const own = createPhoneticEngine({ dictionary: { builtin: async () => [['বারি', 5]] } });
    expect((await own.loadDictionary()).size).toBe(1);
  });

  it('retries after the built-in list fails to load', async () => {
    let calls = 0;
    const engine = createPhoneticEngine({
      dictionary: {
        builtin: async () => {
          if (calls++ === 0) throw new Error('chunk failed');
          return [['বারি', 5]];
        },
      },
    });
    await expect(engine.loadDictionary()).rejects.toThrow('chunk failed');
    expect((await engine.loadDictionary()).size).toBe(1);
  });

  it('exposes the built-in list as a lazy loader', async () => {
    expect((await loadBuiltinWords()).length).toBe(curatedWords().length);
  });
});
