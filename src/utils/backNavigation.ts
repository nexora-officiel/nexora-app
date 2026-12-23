import { useEffect, useRef } from 'react';

type BackEntry = {
  id: number;
  handler: () => void;
};

let nextEntryId = 1;
const backStack: BackEntry[] = [];
let hasAppSentinel = false;

export function ensureBackSentinel(): void {
  if (typeof window === 'undefined') return;
  try {
    const state = window.history.state as { nexoraBase?: boolean; nexoraApp?: boolean } | null;
    if (!state?.nexoraBase && !state?.nexoraApp && !hasAppSentinel) {
      window.history.replaceState({ nexoraBase: true }, '');
      window.history.pushState({ nexoraApp: true }, '');
      hasAppSentinel = true;
    } else if (state?.nexoraApp) {
      hasAppSentinel = true;
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

export function pushBackHistoryMarker(tag: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({ nexoraApp: true, tag, ts: Date.now() }, '');
  } catch {
    // Ignore history restrictions
  }
}

export function consumeTopBackHandler(): boolean {
  const entry = backStack.pop();
  if (!entry) return false;
  entry.handler();
  return true;
}

export function hasPendingBackHandlers(): boolean {
  return backStack.length > 0;
}

/**
 * Registers a close callback while `active` is true so pressing the Android
 * hardware/gesture Back button closes the topmost open sheet, drawer, or modal
 * instead of exiting NEXORA.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    const id = nextEntryId++;
    backStack.push({
      id,
      handler: () => onBackRef.current(),
    });
    pushBackHistoryMarker(`layer-${id}`);

    return () => {
      const idx = backStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [active]);
}
