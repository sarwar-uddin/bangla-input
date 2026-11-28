# Contributing

Thanks for helping. Bug reports, spelling fixes, word-list additions and new conversion cases
are all welcome.

## Setup

You need Node 22 or newer and [pnpm](https://pnpm.io/).

```sh
pnpm install
pnpm test        # vitest: core in Node, DOM and React tests in happy-dom
pnpm typecheck
pnpm lint
pnpm build       # tsup, writes dist/
```

Please run all four before opening a pull request, and add a test for any behaviour you change
or fix (a transliteration, a candidate ranking, a Bijoy sample).

## Word list and tables

The word list, rule tables and autocorrect map were written for this project. Please do not
copy entries from Avro Keyboard, hunspell dictionaries or any other word list or code under a
GPL, LGPL, MPL or other incompatible licence, and do not paste text you do not have the right to
contribute. Words you add yourself, in standard spelling, are fine.

## Licence

By contributing you agree that your contribution is licensed under the
[MIT licence](./LICENSE) of this project.
