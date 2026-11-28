'use client';

import { useCallback, useMemo } from 'react';
import type { PhoneticEngine } from '../dictionary';
import type { PhoneticMode } from '../mode';
import type { PopupStore } from '../popup-store';
import { createFieldComposer, type TextField } from '../dom/field';
import { useBanglaInput } from './context';

/**
 * onKeyDown for a text input or textarea: phonetic typing with the candidate popup while the
 * mode is on (see the `/dom` adapter). Engine, mode and popup come from the provider unless
 * given. Never attach it to fields that must stay Latin (slugs, e-mail addresses, …).
 */
export function usePhoneticKeyDown(
  options: { engine?: PhoneticEngine | null; mode?: PhoneticMode | null; popup?: PopupStore } = {},
): (e: React.KeyboardEvent<TextField>) => void {
  const ctx = useBanglaInput();
  const engine = options.engine ?? ctx.engine;
  const mode = options.mode ?? ctx.mode;
  const popup = options.popup ?? ctx.popup;
  const composer = useMemo(
    () =>
      engine ? createFieldComposer({ engine, popup, isEnabled: () => mode?.get() ?? false }) : null,
    [engine, mode, popup],
  );
  return useCallback(
    (e: React.KeyboardEvent<TextField>) =>
      composer?.keydown(e.currentTarget, {
        key: e.key,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        isComposing: e.nativeEvent.isComposing,
        preventDefault: () => e.preventDefault(),
      }),
    [composer],
  );
}
