'use client';

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { PhoneticEngine } from '../dictionary';
import type { PhoneticMode } from '../mode';
import type { PopupModel, PopupStore } from '../popup-store';
import {
  englishPopupLabels,
  useBanglaInput,
  type PopupLabels,
  type PortalContainer,
} from './context';
import { usePhoneticMode } from './toggle';

export type PhoneticPopupProps = {
  /** Popup store to render. Default: the provider's (or the page-wide store). */
  store?: PopupStore;
  /** Portal target. Default: the provider's, else `document.body`. */
  container?: PortalContainer;
  labels?: Partial<PopupLabels>;
  /** Loads this engine's dictionary as soon as `mode` is on. Default: the provider's. */
  engine?: PhoneticEngine | null;
  /** When it switches off, the popup closes. Default: the provider's. */
  mode?: PhoneticMode | null;
  /** Extra class on the popup card. */
  className?: string;
};

/**
 * Avro-style candidate popup: the romanized word as typed, then the Bangla candidates with the
 * highlighted one marked. Mount once per popup store; every field and editor publishing to that
 * store shares it. It never takes focus (mousedown is cancelled), so the caret, IME and mobile
 * keyboards stay with the field; screen readers follow it through aria-activedescendant on the
 * field and a polite live region when the highlight moves.
 *
 * Styles are self-contained (`bi-popup` classes) and themed only through CSS custom properties
 * with defaults: --bi-bg, --bi-fg, --bi-muted, --bi-border, --bi-hover, --bi-active,
 * --bi-accent, --bi-shadow, --bi-radius, --bi-radius-sm, --bi-font, --bi-font-ui,
 * --bi-font-mono, --bi-z. Set them on the portal container or any ancestor.
 */
export function PhoneticPopup(props: PhoneticPopupProps) {
  const ctx = useBanglaInput();
  const store = props.store ?? ctx.popup;
  const engine = props.engine === undefined ? ctx.engine : props.engine;
  const mode = props.mode === undefined ? ctx.mode : props.mode;
  const labels = { ...ctx.labels, ...props.labels };
  const container = props.container === undefined ? ctx.container : props.container;
  const model = useSyncExternalStore(store.subscribe, store.get, () => null);
  const [on] = usePhoneticMode(mode);

  // The heavy part (the dictionary) loads once phonetic mode is on; switching off closes.
  useEffect(() => {
    if (on) engine?.ensureDictionary();
    else if (mode) store.hide();
  }, [on, engine, mode, store]);

  return (
    <>
      <style href="bi-phonetic-popup" precedence="default">
        {CSS}
      </style>
      {model && (
        <Card
          model={model}
          store={store}
          labels={labels}
          container={container}
          className={props.className}
        />
      )}
    </>
  );
}

function Card({
  model,
  store,
  labels,
  container,
  className,
}: {
  model: PopupModel;
  store: PopupStore;
  labels: PopupLabels;
  container: PortalContainer;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const a = model.anchor();
      if (!a) {
        el.style.visibility = 'hidden';
        return;
      }
      const { offsetWidth: w, offsetHeight: h } = el;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let top = a.bottom + 4;
      // Flip above the line when there is no room below.
      if (top + h > vh - 8 && a.top - h - 4 >= 8) top = a.top - h - 4;
      const left = Math.max(8, Math.min(a.left - 8, vw - w - 8));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      el.style.visibility = 'visible';
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [model]);

  // Portalled so it escapes any transformed or clipping ancestor of the field. Only rendered on
  // the client (the model is null on the server).
  const target = (typeof container === 'function' ? container(model) : container) ?? document.body;
  return createPortal(
    <div
      ref={ref}
      className={className ? `bi-popup ${className}` : 'bi-popup'}
      style={{ visibility: 'hidden' }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <PhoneticCandidates model={model} store={store} labels={labels} />
    </div>,
    target,
  );
}

/** The popup's contents: romanized buffer, candidate listbox, key hint and live region. */
export function PhoneticCandidates({
  model,
  store,
  labels = englishPopupLabels,
}: {
  model: PopupModel;
  store: Pick<PopupStore, 'listboxId' | 'optionId'>;
  labels?: PopupLabels;
}) {
  const n = model.candidates.length;
  return (
    <>
      <div className="bi-popup__latin" aria-hidden="true">
        {model.latin}
      </div>
      <ul
        id={store.listboxId}
        role="listbox"
        aria-label={labels.listbox(model.latin)}
        className="bi-popup__list"
        lang="bn"
      >
        {model.candidates.map((word, i) => (
          <li
            key={word}
            id={store.optionId(i)}
            role="option"
            aria-selected={i === model.index}
            className="bi-popup__option"
            onClick={() => model.pick(i)}
          >
            <span className="bi-popup__num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="bi-popup__word">{word}</span>
          </li>
        ))}
      </ul>
      {n > 1 && labels.hint && (
        <div className="bi-popup__hint" aria-hidden="true">
          {labels.hint}
        </div>
      )}
      <span className="bi-popup__sr" aria-live="polite" aria-atomic="true">
        {model.moved
          ? labels.position(model.candidates[model.index] ?? '', model.index + 1, n)
          : ''}
      </span>
    </>
  );
}

const CSS = `
.bi-popup {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--bi-z, 1000);
  min-width: 9rem;
  max-width: min(20rem, calc(100vw - 16px));
  padding: 4px;
  background: var(--bi-bg, #ffffff);
  color: var(--bi-fg, #18181b);
  border: 1px solid var(--bi-border, #e4e4e8);
  border-radius: var(--bi-radius, 8px);
  box-shadow: var(--bi-shadow, 0 12px 32px -8px rgb(16 16 20 / 0.18), 0 2px 6px rgb(16 16 20 / 0.06));
  font-family: var(--bi-font, 'Noto Sans Bengali', system-ui, sans-serif);
  font-size: 1rem;
  line-height: 1.6;
  text-align: left;
  user-select: none;
  -webkit-user-select: none;
}
.bi-popup__latin {
  padding: 2px 8px 4px;
  margin-bottom: 2px;
  border-bottom: 1px solid var(--bi-border, #e4e4e8);
  color: var(--bi-muted, #6b6b74);
  font-family: var(--bi-font-mono, ui-monospace, 'SFMono-Regular', Menlo, monospace);
  font-size: 0.8125rem;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bi-popup__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.bi-popup__option {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 2px 8px;
  border-radius: var(--bi-radius-sm, 6px);
  cursor: pointer;
  white-space: nowrap;
}
.bi-popup__option:hover {
  background: var(--bi-hover, #f3f3f5);
}
.bi-popup__option[aria-selected='true'] {
  background: var(--bi-active, #fbeaea);
  box-shadow: inset 3px 0 0 var(--bi-accent, #a4161a);
  font-weight: 600;
}
.bi-popup__num {
  min-width: 1ch;
  color: var(--bi-muted, #6b6b74);
  font-family: var(--bi-font-ui, system-ui, sans-serif);
  font-size: 0.75rem;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
.bi-popup__word {
  overflow: hidden;
  text-overflow: ellipsis;
}
.bi-popup__hint {
  padding: 3px 8px 1px;
  margin-top: 2px;
  border-top: 1px solid var(--bi-border, #e4e4e8);
  color: var(--bi-muted, #6b6b74);
  font-family: var(--bi-font-ui, system-ui, sans-serif);
  font-size: 0.6875rem;
  line-height: 1.4;
  white-space: nowrap;
}
.bi-popup__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .bi-popup__option {
    transition: background-color 80ms ease;
  }
}
@media (forced-colors: active) {
  .bi-popup__option[aria-selected='true'] {
    outline: 2px solid Highlight;
  }
}
`;
