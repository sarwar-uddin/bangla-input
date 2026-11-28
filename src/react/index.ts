/**
 * bangla-input/react — React bindings: the candidate popup, the on/off toggle and
 * hook, an onKeyDown hook for inputs and textareas, and a provider that shares the engine,
 * mode, labels and portal container. Themed only through `--bi-*` CSS custom properties.
 */
export {
  BanglaInputContext,
  englishPopupLabels,
  useBanglaInput,
  type BanglaInputContextValue,
  type PopupLabels,
  type PortalContainer,
} from './context';
export { BanglaInputProvider, type BanglaInputProviderProps } from './provider';
export { PhoneticCandidates, PhoneticPopup, type PhoneticPopupProps } from './popup';
export {
  PhoneticToggle,
  usePhoneticMode,
  type PhoneticToggleProps,
  type ToggleLabels,
} from './toggle';
export { usePhoneticKeyDown } from './use-key-down';
