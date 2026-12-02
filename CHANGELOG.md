# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-03

### Added

- `bangla-input/prosemirror`: phone keyboards in ProseMirror and Tiptap, as in 0.2.0 for plain
  fields: text inserted without a real key press goes through the per-key path, Backspace on a
  phone edits the open word, and a romanized word the keyboard composed as a whole is converted
  when the composition ends (or as soon as the next key arrives).

## [0.2.0] - 2026-12-03

### Added

- `bangla-input/dom`: phone keyboards. `attach` also handles text inserted without a real key
  press (`beforeinput`) through the per-key path, and converts a romanized word that the keyboard
  composed as a whole when the composition ends.

### Fixed

- `bangla-input/dom`: a phone keyboard's placeholder keydown ("Unidentified") no longer ends the
  word being composed.

## [0.1.0] - 2026-11-28

First public release.

### Added

- Core (`bangla-input`): Avro-style phonetic transliteration (`transliterate`,
  `transliterateWord`, `phoneticKey`), the candidate search over a built-in curated word list
  (loaded lazily as its own chunk), autocorrect for English-style spellings, learned choices
  (`createLocalLearnStore`, `createMemoryLearnStore`), the popup state machine (`composeKey`),
  the popup store, the on/off mode with the Ctrl+M shortcut, and the Bijoy (SutonnyMJ) to
  Unicode converter (`bijoyToUnicode`, `looksLikeBijoy`).
- `bangla-input/dom`: phonetic typing for plain `<input>` and `<textarea>` elements.
- `bangla-input/prosemirror`: ProseMirror plugin, Tiptap extension and Bijoy conversion of a
  document or selection.
- `bangla-input/react`: candidate popup, toggle button, `usePhoneticKeyDown` and a provider.

[0.3.0]: https://github.com/sarwar-uddin/bangla-input/releases/tag/v0.3.0
[0.2.0]: https://github.com/sarwar-uddin/bangla-input/releases/tag/v0.2.0
[0.1.0]: https://github.com/sarwar-uddin/bangla-input/releases/tag/v0.1.0
