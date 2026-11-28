/**
 * bangla-input — Bangla text input without a Bangla keyboard.
 *
 * Core layer: framework-agnostic and dependency-free (Node and browser). Avro-style phonetic
 * transliteration, the candidate search, autocorrect, learning, the dictionary model and the
 * Bijoy (SutonnyMJ) → Unicode converter. Adapters live in `/dom`, `/prosemirror` and `/react`.
 */

export {
  PHONETIC_WORD_CHAR,
  phoneticKey,
  transliterate,
  transliterateWord,
  type PhoneticBuffer,
  type PhoneticEdit,
} from './phonetic';
export {
  buildDictionary,
  dictionaryVariants,
  MAX_CANDIDATES,
  rankCandidates,
  wordWeight,
  type PhoneticDictionary,
  type TrieNode,
  type Variant,
} from './suggest';
export { AUTOCORRECT_SIZE, autocorrectFor } from './autocorrect';
export {
  createLocalLearnStore,
  createMemoryLearnStore,
  type LearnStore,
  type LocalLearnStoreOptions,
  type StorageLike,
} from './learn';
export {
  createPhoneticEngine,
  loadBuiltinWords,
  type DictionaryConfig,
  type DictionarySource,
  type EngineConfig,
  type PhoneticEngine,
  type WordEntries,
} from './dictionary';
export {
  composeKey,
  compositionIsCurrent,
  highlight,
  pickCandidate,
  type ComposeEdit,
  type ComposeEngine,
  type ComposeResult,
  type Composition,
} from './compose';
export {
  createPopupStore,
  defaultPopupStore,
  type PopupAnchor,
  type PopupModel,
  type PopupStore,
} from './popup-store';
export {
  createPhoneticMode,
  isPhoneticShortcut,
  type PhoneticMode,
  type PhoneticModeOptions,
} from './mode';
export { bijoyToUnicode, looksLikeBijoy } from './bijoy';
