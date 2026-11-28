'use client';

import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import type { PhoneticMode } from '../mode';
import { useBanglaInput } from './context';

const noop = () => () => {};
const off = () => false;

/**
 * The on/off state of phonetic typing, from `mode` or the provider's. False during server
 * rendering and hydration, then the stored value.
 */
export function usePhoneticMode(mode?: PhoneticMode | null): [boolean, (on: boolean) => void] {
  const ctx = useBanglaInput();
  const m = mode ?? ctx.mode;
  const on = useSyncExternalStore(m?.subscribe ?? noop, m?.get ?? off, off);
  const set = useCallback((next: boolean) => m?.set(next), [m]);
  return [on, set];
}

export type ToggleLabels = {
  /** Visible content while on / off. */
  on: ReactNode;
  off: ReactNode;
  /** Tooltip. */
  title?: string;
  /** A fixed accessible name (recommended when the visible text is a symbol). */
  ariaLabel?: string;
  /** Extra screen-reader text after the visible content, e.g. "phonetic typing on". */
  srState?: (on: boolean) => string;
};

export type PhoneticToggleProps = {
  labels: ToggleLabels;
  mode?: PhoneticMode | null;
  className?: string | ((on: boolean) => string);
  /** Class for the screen-reader-only span (default: inline visually-hidden styles). */
  srOnlyClassName?: string;
};

const SR_ONLY: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/**
 * A toggle button (aria-pressed) for phonetic typing. It never takes focus from the field
 * being typed in (mousedown is cancelled), so it can sit next to or inside the field.
 */
export function PhoneticToggle({ labels, mode, className, srOnlyClassName }: PhoneticToggleProps) {
  const [on, setOn] = usePhoneticMode(mode);
  const sr = labels.srState?.(on);
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setOn(!on)}
      aria-pressed={on}
      aria-label={labels.ariaLabel}
      title={labels.title}
      className={typeof className === 'function' ? className(on) : className}
      data-state={on ? 'on' : 'off'}
    >
      {on ? labels.on : labels.off}
      {sr && (
        <span className={srOnlyClassName} style={srOnlyClassName ? undefined : SR_ONLY}>
          {sr}
        </span>
      )}
    </button>
  );
}
