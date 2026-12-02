# bangla-input

Bangla text input for the web, for people without a Bangla keyboard.

- **Avro-style phonetic typing.** Type `ami banglay gan gai`, get `আমি বাংলায় গান গাই`. It follows
  the phonetic conventions people already know from Avro Phonetic (capitals for alternative
  letters, automatic conjuncts, a backtick to break them, `.` → `।`) and shows a **candidate
  popup** while a word is typed: loose readings of the romanization that spell real words, ranked
  by frequency, plus an autocorrect list for English-style spellings (`dhaka` → ঢাকা) and the
  writer's own learned choices.
- **Bijoy → Unicode.** Converts text typed with the Bijoy keyboard into a SutonnyMJ-family font
  (`Avwg evsjvq Mvb MvB`) into Unicode Bangla, with the visual-to-logical reordering of vowel
  signs and reph.

The core has **zero dependencies** and runs in Node and the browser. Thin adapters add phonetic
typing to plain `<input>` / `<textarea>` elements, ProseMirror and Tiptap editors, and React.

## Features

- Strict phonetic transliteration of whole texts, and per-keystroke typing that shows the
  converted word in place as it is typed
- Candidate popup with keyboard navigation, click to pick, and screen-reader support
  (`aria-activedescendant` and a polite live region; the popup never takes focus)
- Built-in curated word list (about 20 KB gzipped) loaded lazily as its own chunk the first time
  it is needed; add your own word sources with weights
- Common inflections understood on top of dictionary words (সরকার → সরকারের, ঢাকা → ঢাকায়)
- Learning: a candidate picked over the default comes first next time (in memory or in
  `localStorage`)
- On/off switch remembered per browser and synced across tabs, with Avro's Ctrl+M shortcut
- Bijoy (SutonnyMJ) → Unicode conversion of strings, or of a ProseMirror / Tiptap document or
  selection with marks preserved
- Themeable with CSS custom properties; ESM only, TypeScript types included, `sideEffects: false`

## Install

```sh
npm install bangla-input
# or: pnpm add bangla-input / yarn add bangla-input
```

The adapters use optional peer dependencies. Install only what you use:

| Import                     | What                                                                                   | Needs                        |
| -------------------------- | -------------------------------------------------------------------------------------- | ---------------------------- |
| `bangla-input`             | Core: engine, suggestions, autocorrect, learning, dictionary, popup state, mode, Bijoy | nothing (Node and browser)   |
| `bangla-input/dom`         | Phonetic typing for plain `<input>` / `<textarea>`: key handling, caret measurement    | a browser                    |
| `bangla-input/prosemirror` | ProseMirror plugin, Tiptap extension, Bijoy conversion of a document or selection      | `@tiptap/core`, `@tiptap/pm` |
| `bangla-input/react`       | Candidate popup, toggle button and hook, `onKeyDown` hook, provider                    | `react`, `react-dom` (19+)   |

The package is ESM only and requires Node 22 or newer when used on the server. The React entry
is marked `'use client'`, so it can be imported straight from Next.js app-router components.

## Quick start

### Core

```ts
import { bijoyToUnicode, createPhoneticEngine, transliterate } from 'bangla-input';

transliterate('ami banglay gan gai.'); // 'আমি বাংলায় গান গাই।'
bijoyToUnicode('Avwg evsjvq Mvb MvB'); // 'আমি বাংলায় গান গাই'

const engine = createPhoneticEngine();
await engine.loadDictionary(); // or engine.ensureDictionary() to load in the background
engine.candidates('sorkar'); // ['সরকার', …]
```

A fuller setup, with learned choices kept in `localStorage` and an extra word source:

```ts
import { createLocalLearnStore, createPhoneticEngine } from 'bangla-input';

const engine = createPhoneticEngine({
  learn: createLocalLearnStore({ prefix: 'my-app.phonetic' }), // stored at 'my-app.phonetic.learned'
  dictionary: {
    builtin: true, // default; false leaves it out; a function replaces it
    sources: [
      // Any `() => Promise<[word, weight][]>`, optionally with a weight multiplier.
      { load: () => fetch('/words.json').then((r) => r.json()), weight: 8 },
    ],
  },
});
engine.ensureDictionary(); // start loading in the background (idempotent)
engine.candidates('bari'); // ['বাড়ি', 'বারি', …] (learned / autocorrect / strict until loaded)
```

### Plain input or textarea

```ts
import { createPhoneticEngine, createPhoneticMode } from 'bangla-input';
import { createFieldComposer } from 'bangla-input/dom';

const engine = createPhoneticEngine();
const mode = createPhoneticMode({ storageKey: 'my-app.phonetic' });
const composer = createFieldComposer({ engine, isEnabled: mode.get });
const detach = composer.attach(document.querySelector('textarea')!);
// Render `defaultPopupStore` yourself, or use the React popup.
```

Also exported: `setFieldValue(el, value, caret?)` (sets a value so framework change tracking
sees it) and `caretRect(el, offset)` (viewport rectangle of a character offset). Without React,
subscribe to `defaultPopupStore` (or your own `createPopupStore()`) and draw `store.get()`: the
romanized word, the candidates, the highlighted index and an `anchor()` rectangle to position
against.

### Tiptap / ProseMirror

```ts
import { PhoneticTyping, phoneticPlugin, convertBijoyInEditor } from 'bangla-input/prosemirror';

// Tiptap
useEditor({ extensions: [StarterKit, PhoneticTyping.configure({ engine, isEnabled: mode.get })] });

// Plain ProseMirror (built on @tiptap/pm)
EditorState.create({
  schema,
  plugins: [phoneticPlugin({ engine, isEnabled: mode.get }), ...keymaps],
});

convertBijoyInEditor(editor); // selection, or the whole document; marks survive
```

`bijoyTransaction(state)` returns the conversion as a transaction (or null); `convertBijoy(view)`
runs it on a plain `EditorView`. Put the plugin before your keymaps (the Tiptap extension has
priority 1000) so Enter, Tab and the arrows reach the popup first.

### React

```tsx
import { createPhoneticEngine, createPhoneticMode } from 'bangla-input';
import {
  BanglaInputProvider,
  PhoneticPopup,
  PhoneticToggle,
  usePhoneticKeyDown,
} from 'bangla-input/react';

const engine = createPhoneticEngine();
const mode = createPhoneticMode({ storageKey: 'my-app.phonetic' });

function Editor() {
  return (
    <BanglaInputProvider
      engine={engine} // or dictionary={…} learn={…} to have one created
      mode={mode}
      container={() => document.querySelector('#app')} // or an element, or (model) => element
      labels={{
        listbox: (latin) => `“${latin}”-এর বাংলা বানান`,
        hint: '↑↓ বাছুন · স্পেস নিন',
        position: (word, i, n) => `${word}, ${n}টির মধ্যে ${i}`,
      }}
    >
      <PhoneticToggle labels={{ on: 'বাংলা', off: 'English', title: 'Ctrl+M' }} />
      <Field />
      <PhoneticPopup />
    </BanglaInputProvider>
  );
}

function Field() {
  const onKeyDown = usePhoneticKeyDown();
  return <textarea onKeyDown={onKeyDown} />;
}
```

Every provider value can also be passed straight to the component or hook (`engine`, `mode`,
`store`/`popup`, `labels`, `container`), so no provider is needed. `PhoneticPopup` loads the
engine's dictionary when the mode switches on and closes when it switches off. `PhoneticToggle`
renders a `<button aria-pressed>`; `labels.ariaLabel` gives it a fixed name when the visible text
is a symbol, and `className` may be a function of the state. Labels default to English.

Inside a modal `<dialog>`, portal the popup into the dialog (it lives in the top layer):
`container={(m) => m.target?.closest('dialog') ?? document.body}`.

## Keyboard behaviour

While a word is being composed the field shows the highlighted candidate in place:

| Key                    | Effect                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| Letters, digits        | Extend the romanized word; the field shows the best candidate. Digits are typed as Bangla digits (২০২৬)  |
| ↓ / Tab, ↑ / Shift+Tab | Move the highlight (only with more than one candidate)                                                   |
| Space, punctuation     | Commit the highlighted word, then insert the key                                                         |
| `.`                    | Becomes the dari `।`; a backtick right after it turns it back into a full stop                           |
| Enter                  | Commit; it inserts nothing only if the highlight was moved (a plain Enter still submits / ends the line) |
| Esc                    | Replace the word with the strict conversion and close                                                    |
| Backspace              | Drop the last romanized key and re-suggest                                                               |
| Click on a candidate   | Commit that candidate                                                                                    |
| Ctrl+M                 | Toggle phonetic typing, when you wire `isPhoneticShortcut(e)` to `mode.toggle()`                         |

Digits are never used to pick a candidate. Keys pressed during an IME composition and anything
with Ctrl / Alt / Meta are left alone, and with the mode off fields are not touched at all, so a
system Bangla keyboard keeps working as before.

## Dictionary and learning

Candidates for a romanized word come, in this order, from:

1. **Learned choices.** Picking anything but the first candidate is remembered for that
   romanized spelling and offered first next time. `createMemoryLearnStore()` keeps choices for
   the page; `createLocalLearnStore({ prefix })` persists them in `localStorage` under
   `${prefix}.learned` (most recent kept, capped at 2000 by default, falling back to memory when
   storage is blocked or full). Implement the small `LearnStore` interface to store them
   elsewhere, such as on a server per user.
2. **Autocorrect.** A small curated map of English-style spellings (`bangladesh`, `police`,
   `january`) to their Bangla spelling.
3. **Dictionary readings.** The romanized word is read loosely (i may be ি or ী, s may be স, শ or ষ,
   a missing o may be the inherent vowel or a conjunct) and every reading that spells a known
   word, or a known word plus a common inflection, is a candidate. Readings are ranked by word
   frequency and by how far they stray from the strict reading. The search is a bounded beam
   search over a character trie, well under a millisecond for ordinary words.
4. **The strict conversion**, always present (it is what Esc commits).

The dictionary is built the first time it is needed from the built-in word list (a dynamic
`import()`, so it is its own chunk and stays out of your main bundle) plus any `sources` you
pass, whose weights add up with the built-in ones. Until it has loaded, candidates fall back to
learned / autocorrect / strict, so typing never waits. `buildDictionary(entries)`,
`dictionaryVariants`, `rankCandidates` and `wordWeight` are exported for custom setups.

`createPhoneticMode` and `PhoneticToggle` import nothing heavy, so a page can render the toggle
and `import()` the rest when the user switches phonetic typing on.

## Theming

The popup's styles are self-contained (`bi-popup` classes, injected once) and read only these
custom properties, each with a light default. Set them on the portal container or any ancestor.

| Variable         | Default                                      | Used for                      |
| ---------------- | -------------------------------------------- | ----------------------------- |
| `--bi-bg`        | `#ffffff`                                    | Card background               |
| `--bi-fg`        | `#18181b`                                    | Candidate text                |
| `--bi-muted`     | `#6b6b74`                                    | Romanized word, numbers, hint |
| `--bi-border`    | `#e4e4e8`                                    | Card border and separators    |
| `--bi-hover`     | `#f3f3f5`                                    | Hovered candidate             |
| `--bi-active`    | `#fbeaea`                                    | Highlighted candidate         |
| `--bi-accent`    | `#a4161a`                                    | Highlight marker              |
| `--bi-shadow`    | soft drop shadow                             | Card shadow                   |
| `--bi-radius`    | `8px`                                        | Card corners                  |
| `--bi-radius-sm` | `6px`                                        | Candidate corners             |
| `--bi-font`      | `'Noto Sans Bengali', system-ui, sans-serif` | Candidates                    |
| `--bi-font-ui`   | `system-ui, sans-serif`                      | Numbers and hint              |
| `--bi-font-mono` | `ui-monospace, …`                            | Romanized word                |
| `--bi-z`         | `1000`                                       | Stacking                      |

```css
@media (prefers-color-scheme: dark) {
  :root {
    --bi-bg: #1c1c20;
    --bi-fg: #f4f4f5;
    --bi-muted: #a1a1aa;
    --bi-border: #33333a;
    --bi-hover: #26262c;
    --bi-active: #3a1d1f;
  }
}
```

## Core API

| Export                                                                                             | Purpose                                                                                                   |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `transliterate(text)`, `transliterateWord(word)`                                                   | Strict romanized → Bangla conversion.                                                                     |
| `phoneticKey(…)`                                                                                   | Low-level per-keystroke word buffer (no popup).                                                           |
| `composeKey(…)`, `pickCandidate`, `highlight`, `compositionIsCurrent`                              | The pure popup state machine both adapters drive.                                                         |
| `createPhoneticEngine(config)` → `PhoneticEngine`                                                  | `candidates`, `learn`, `learned`, `loadDictionary`, `ensureDictionary`, `getDictionary`, `setDictionary`. |
| `buildDictionary(entries)`, `dictionaryVariants`, `rankCandidates`, `wordWeight`                   | The trie dictionary and the loose-reading beam search.                                                    |
| `loadBuiltinWords()`                                                                               | The built-in list as a lazy loader.                                                                       |
| `autocorrectFor(latin)`                                                                            | Curated spelling for English-style romanizations.                                                         |
| `LearnStore`, `createLocalLearnStore({ prefix, storage, maxEntries })`, `createMemoryLearnStore()` | Where chosen candidates are remembered.                                                                   |
| `createPhoneticMode({ storageKey, defaultOn })` → `PhoneticMode`                                   | The on/off switch: `get`, `set`, `toggle`, `subscribe` (localStorage `'on'`/`'off'`, synced across tabs). |
| `isPhoneticShortcut(e)`                                                                            | Ctrl+M, Avro's toggle shortcut.                                                                           |
| `createPopupStore(idPrefix)`, `defaultPopupStore`                                                  | Popup model shared by fields and the renderer; keeps `aria-activedescendant` on the field.                |
| `bijoyToUnicode(text)`, `looksLikeBijoy(text)`                                                     | Bijoy (SutonnyMJ) → Unicode, and a rough check for Bijoy-encoded text.                                    |

## Browsers and mobile

Phonetic typing works from `keydown` events with a physical keyboard. Phone keyboards send no
usable key presses, so `composer.attach(el)` for plain fields and the ProseMirror plugin (and
so the Tiptap extension) also listen to what they send instead:

- Text inserted without a real key press (`beforeinput` with `insertText`) goes through the same
  per-key path, so the word converts and the popup follows as it is typed.
- Keyboards that compose a whole word before handing it over (Gboard with suggestions on, for
  example) show the romanized word while it is composed; it is converted, with the popup open on
  it, as soon as the keyboard finishes the word. Compositions in other scripts are left alone.

The React hook `usePhoneticKeyDown` still works from `keydown` only; for phones, attach the DOM
composer to the field instead (`composer.attach(ref.current)` in an effect). The Bijoy converter
works anywhere.

It uses only standard DOM APIs (`keydown`, `beforeinput`, `compositionend`, `selectionStart`,
`getComputedStyle`) and no browser-specific code. Never enable it on fields that must stay Latin,
such as e-mail addresses, URLs or slugs.

## Not affiliated with Avro Keyboard

This is an independent implementation. It is not affiliated with, endorsed by or derived from
OmicronLab or Avro Keyboard. It contains no code, rule tables or dictionary from Avro Keyboard,
and no code or data from any other GPL, LGPL or MPL project. The rule tables, engine, word list
and converter logic were written for this package; the word list is not derived from Avro,
hunspell or any other third-party list. The Bijoy glyph table follows the long-standing public
mapping of the SutonnyMJ font encoding. "Avro" is used only to describe the familiar phonetic
typing convention that many Bangla writers already know.

## Development

```sh
pnpm install
pnpm test        # vitest: core in Node, DOM and React tests in happy-dom
pnpm typecheck
pnpm lint
pnpm build       # tsup → dist/
```

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Licence

[MIT](./LICENSE) © 2026 Sarwar Uddin
