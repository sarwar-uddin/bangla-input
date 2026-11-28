/**
 * The on/off switch for phonetic typing, remembered per browser in localStorage ('on' / 'off')
 * and kept in sync across tabs. Off means fields are left completely alone, so a system Avro /
 * Unicode keyboard keeps working as before. Tiny and dependency-free: a page can render the
 * toggle without loading the engine.
 */

export type PhoneticMode = {
  /** Current state (false on the server and before storage is readable). */
  get(): boolean;
  set(on: boolean): void;
  toggle(): void;
  /** Called on every change, including changes from other tabs. */
  subscribe(listener: () => void): () => void;
};

export type PhoneticModeOptions = {
  /** localStorage key. Default `bangla-input.mode`. */
  storageKey?: string;
  /** State when nothing is stored. Default false. */
  defaultOn?: boolean;
};

export function createPhoneticMode(options: PhoneticModeOptions = {}): PhoneticMode {
  const key = options.storageKey ?? 'bangla-input.mode';
  const fallback = options.defaultOn ?? false;
  const listeners = new Set<() => void>();
  let on: boolean | null = null;

  const read = (): boolean => {
    if (typeof window === 'undefined') return false;
    if (on === null) {
      try {
        const stored = window.localStorage.getItem(key);
        on = stored === null ? fallback : stored === 'on';
      } catch {
        on = fallback;
      }
    }
    return on;
  };
  const emit = () => {
    for (const l of listeners) l();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key) return;
    on = e.newValue === null ? fallback : e.newValue === 'on';
    emit();
  };

  const mode: PhoneticMode = {
    get: read,
    set(next) {
      on = next;
      try {
        window.localStorage.setItem(key, next ? 'on' : 'off');
      } catch {
        // Private mode or blocked storage: the switch still works for this page.
      }
      emit();
    },
    toggle: () => mode.set(!read()),
    subscribe(listener) {
      if (listeners.size === 0 && typeof window !== 'undefined')
        window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== 'undefined')
          window.removeEventListener('storage', onStorage);
      };
    },
  };
  return mode;
}

/** Ctrl+M, Avro's default shortcut for switching phonetic typing on and off. */
export function isPhoneticShortcut(e: {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  key: string;
}): boolean {
  return e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm';
}
