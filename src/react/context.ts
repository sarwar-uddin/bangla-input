'use client';

import { createContext, useContext } from 'react';
import type { PhoneticEngine } from '../dictionary';
import type { PhoneticMode } from '../mode';
import { defaultPopupStore, type PopupModel, type PopupStore } from '../popup-store';

/** Text the popup shows or announces. Pass Bangla strings for a Bangla UI. */
export type PopupLabels = {
  /** Accessible name of the candidate list. */
  listbox: (latin: string) => string;
  /** Key hint under the list (shown when there is more than one candidate). Empty hides it. */
  hint: string;
  /** Live-region announcement when the highlight moves (`position` is 1-based). */
  position: (word: string, position: number, total: number) => string;
};

export const englishPopupLabels: PopupLabels = {
  listbox: (latin) => `Bangla suggestions for ${latin}`,
  hint: '↑↓ choose · Space accept · Esc raw',
  position: (word, i, n) => `${word}, ${i} of ${n}`,
};

/** Where the popup is portalled: an element, or a function of the model (e.g. the field's dialog). */
export type PortalContainer = Element | null | ((model: PopupModel) => Element | null);

export type BanglaInputContextValue = {
  engine: PhoneticEngine | null;
  mode: PhoneticMode | null;
  popup: PopupStore;
  labels: PopupLabels;
  container: PortalContainer;
};

export const BanglaInputContext = createContext<BanglaInputContextValue>({
  engine: null,
  mode: null,
  popup: defaultPopupStore,
  labels: englishPopupLabels,
  container: null,
});

export function useBanglaInput(): BanglaInputContextValue {
  return useContext(BanglaInputContext);
}
