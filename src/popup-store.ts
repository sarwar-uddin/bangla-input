/**
 * The candidate popup's state and who owns it. Fields and editors publish their composition to
 * a popup store; a renderer (the React `PhoneticPopup`, or your own) subscribes and draws it.
 * The store also keeps the focused element's ARIA in sync (aria-activedescendant → the
 * highlighted option), since focus never leaves the field.
 *
 * One store per page is the usual setup (`defaultPopupStore`); create more with
 * `createPopupStore` when independent widgets each render their own popup.
 */

export type PopupAnchor = { left: number; top: number; bottom: number };

export type PopupModel = {
  /** The field or editor this popup belongs to. */
  owner: object;
  latin: string;
  candidates: string[];
  index: number;
  moved: boolean;
  /** Viewport rectangle of the word's start (measured on demand, e.g. after scrolling). */
  anchor: () => PopupAnchor | null;
  /** Commit candidate i (a click). */
  pick: (index: number) => void;
  /** The focused element that should carry aria-activedescendant. */
  target?: Element | null;
};

export type PopupStore = {
  /** id of the listbox element; options are `optionId(i)`. */
  readonly listboxId: string;
  optionId(index: number): string;
  show(model: PopupModel): void;
  /** Closes the popup; with an owner, only if that owner has it open. */
  hide(owner?: object): void;
  get(): PopupModel | null;
  subscribe(listener: () => void): () => void;
};

export function createPopupStore(idPrefix = 'bi-phonetic'): PopupStore {
  const listboxId = `${idPrefix}-candidates`;
  const optionId = (i: number) => `${idPrefix}-candidate-${i}`;
  let model: PopupModel | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const l of listeners) l();
  };

  function setAria(target: Element | null | undefined, index: number | null) {
    if (!target) return;
    if (index === null) {
      target.removeAttribute('aria-activedescendant');
      target.removeAttribute('aria-controls');
      target.removeAttribute('aria-autocomplete');
    } else {
      target.setAttribute('aria-autocomplete', 'list');
      target.setAttribute('aria-controls', listboxId);
      target.setAttribute('aria-activedescendant', optionId(index));
    }
  }

  return {
    listboxId,
    optionId,
    show(next) {
      if (model?.target && model.target !== next.target) setAria(model.target, null);
      model = next;
      setAria(next.target, next.index);
      emit();
    },
    hide(owner) {
      if (!model || (owner && model.owner !== owner)) return;
      setAria(model.target, null);
      model = null;
      emit();
    },
    get: () => model,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The page-wide popup store the adapters use unless given another. */
export const defaultPopupStore: PopupStore = createPopupStore();
