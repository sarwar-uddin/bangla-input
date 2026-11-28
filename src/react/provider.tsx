'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { createPhoneticEngine, type DictionaryConfig, type PhoneticEngine } from '../dictionary';
import type { LearnStore } from '../learn';
import type { PhoneticMode } from '../mode';
import { defaultPopupStore, type PopupStore } from '../popup-store';
import {
  BanglaInputContext,
  englishPopupLabels,
  type PopupLabels,
  type PortalContainer,
} from './context';

export type BanglaInputProviderProps = {
  /** A ready engine. Without one, an engine is created from `dictionary` and `learn`. */
  engine?: PhoneticEngine;
  dictionary?: DictionaryConfig;
  learn?: LearnStore;
  /** The on/off switch the toggle, popup and fields share. */
  mode?: PhoneticMode | null;
  popup?: PopupStore;
  labels?: Partial<PopupLabels>;
  /** Portal target for the popup (default `document.body`). */
  container?: PortalContainer;
  children: ReactNode;
};

/**
 * Shares one engine, mode, popup store, labels and portal container with the toggle, popup and
 * field hooks below it. Every value can also be passed to those components directly.
 */
export function BanglaInputProvider({
  engine,
  dictionary,
  learn,
  mode = null,
  popup = defaultPopupStore,
  labels,
  container = null,
  children,
}: BanglaInputProviderProps) {
  // Config is read once: an engine owns its dictionary and memo for the page's lifetime.
  const [own] = useState(() => engine ?? createPhoneticEngine({ dictionary, learn }));
  const value = useMemo(
    () => ({
      engine: engine ?? own,
      mode,
      popup,
      labels: { ...englishPopupLabels, ...labels },
      container,
    }),
    [engine, own, mode, popup, labels, container],
  );
  return <BanglaInputContext.Provider value={value}>{children}</BanglaInputContext.Provider>;
}
