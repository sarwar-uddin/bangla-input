// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { createPhoneticMode, isPhoneticShortcut } from '../src/mode';

beforeEach(() => window.localStorage.clear());

describe('phonetic mode', () => {
  it('reads and writes localStorage under its key', () => {
    window.localStorage.setItem('my-app.phonetic', 'on');
    const mode = createPhoneticMode({ storageKey: 'my-app.phonetic' });
    expect(mode.get()).toBe(true);
    let calls = 0;
    const off = mode.subscribe(() => calls++);
    mode.toggle();
    expect(mode.get()).toBe(false);
    expect(window.localStorage.getItem('my-app.phonetic')).toBe('off');
    expect(calls).toBe(1);
    off();
  });

  it('follows other tabs', () => {
    const mode = createPhoneticMode({ storageKey: 'k' });
    expect(mode.get()).toBe(false);
    const unsubscribe = mode.subscribe(() => {});
    window.dispatchEvent(new StorageEvent('storage', { key: 'k', newValue: 'on' }));
    expect(mode.get()).toBe(true);
    unsubscribe();
  });

  it('defaults when nothing is stored', () => {
    expect(createPhoneticMode({ defaultOn: true }).get()).toBe(true);
  });

  it('recognises Ctrl+M only', () => {
    const k = { ctrlKey: true, metaKey: false, altKey: false };
    expect(isPhoneticShortcut({ ...k, key: 'm' })).toBe(true);
    expect(isPhoneticShortcut({ ...k, key: 'M' })).toBe(true);
    expect(isPhoneticShortcut({ ...k, altKey: true, key: 'm' })).toBe(false);
    expect(isPhoneticShortcut({ ...k, ctrlKey: false, key: 'm' })).toBe(false);
  });
});
