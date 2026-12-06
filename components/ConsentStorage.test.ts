import { afterEach, describe, expect, it } from 'vitest';
import { getConsentStatus, safeGetLocalStorageItem, safeSetLocalStorageItem, setConsentStatus } from './ConsentDialog';

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

const installStorage = (storage: Pick<Storage, 'getItem' | 'setItem'>) => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
};

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe('consent persistence', () => {
  it.each(['accepted', 'declined', 'pending'] as const)('reads the explicit %s choice', (status) => {
    installStorage({ getItem: () => status, setItem: () => undefined });
    expect(getConsentStatus()).toBe(status);
  });

  it('fails closed to pending for missing or arbitrary stored values', () => {
    installStorage({ getItem: () => 'unexpected-value', setItem: () => undefined });
    expect(getConsentStatus()).toBe('pending');
    installStorage({ getItem: () => null, setItem: () => undefined });
    expect(getConsentStatus()).toBe('pending');
  });

  it('keeps the session usable when storage access throws and never infers acceptance', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => { throw new DOMException('Blocked by privacy settings', 'SecurityError'); },
    });
    expect(getConsentStatus()).toBe('pending');
    expect(safeGetLocalStorageItem('face-rating-language')).toBeNull();
    expect(safeSetLocalStorageItem('face-rating-language', 'vi')).toBe(false);
    expect(() => setConsentStatus('accepted')).not.toThrow();
  });

  it('safely reads and writes an explicitly stored language value', () => {
    let written: string | null = null;
    installStorage({
      getItem: (key) => key === 'face-rating-language' ? 'vi' : null,
      setItem: (_key, value) => { written = value; },
    });
    expect(safeGetLocalStorageItem('face-rating-language')).toBe('vi');
    expect(safeSetLocalStorageItem('face-rating-language', 'en')).toBe(true);
    expect(written).toBe('en');
  });

  it('persists only the caller’s explicit choice when storage is available', () => {
    let written: string | null = null;
    installStorage({ getItem: () => null, setItem: (_key, value) => { written = value; } });
    setConsentStatus('declined');
    expect(written).toBe('declined');
  });
});
