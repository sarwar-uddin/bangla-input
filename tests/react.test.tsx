import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createPhoneticMode } from '../src/mode';
import { createPopupStore } from '../src/popup-store';
import { PhoneticCandidates, PhoneticPopup, PhoneticToggle } from '../src/react';

const store = createPopupStore('t');
const model = {
  owner: {},
  latin: 'sorkar',
  candidates: ['সরকার', 'সর্কার'],
  index: 1,
  moved: true,
  anchor: () => null,
  pick: () => {},
};

describe('popup markup', () => {
  it('is an accessible listbox with the highlighted option marked', () => {
    const html = renderToStaticMarkup(
      createElement(PhoneticCandidates, {
        model,
        store,
      }),
    );
    expect(html).toContain('role="listbox"');
    expect(html).toContain('aria-label="Bangla suggestions for sorkar"');
    expect(html).toContain(`id="${store.optionId(0)}"`);
    expect(html).toMatch(
      new RegExp(`id="${store.optionId(1)}" role="option" aria-selected="true"`),
    );
    expect(html).toContain('>sorkar<');
    expect(html).toContain('সর্কার, 2 of 2');
  });
});

describe('labels and toggle', () => {
  it('uses the labels it is given (a Bangla UI)', () => {
    const html = renderToStaticMarkup(
      <PhoneticCandidates
        model={model}
        store={store}
        labels={{
          listbox: (l) => `${l}-এর বাংলা`,
          hint: '↑↓ বাছুন',
          position: (w, i, n) => `${w}, ${n}টির ${i} নম্বর`,
        }}
      />,
    );
    expect(html).toContain('aria-label="sorkar-এর বাংলা"');
    expect(html).toContain('↑↓ বাছুন');
    expect(html).toContain('সর্কার, 2টির 2 নম্বর');
  });

  it('renders the toggle off on the server, with a fixed accessible name', () => {
    const mode = createPhoneticMode({ storageKey: 'x' });
    const html = renderToStaticMarkup(
      <PhoneticToggle
        mode={mode}
        labels={{ on: 'অ', off: 'অ', ariaLabel: 'বাংলা লিখুন' }}
        className={(on) => (on ? 'is-on' : 'is-off')}
      />,
    );
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-label="বাংলা লিখুন"');
    expect(html).toContain('class="is-off"');
  });

  it('renders no card on the server, only its stylesheet', () => {
    const html = renderToStaticMarkup(<PhoneticPopup store={store} />);
    expect(html).toContain('.bi-popup');
    expect(html).not.toContain('role="listbox"');
  });
});
