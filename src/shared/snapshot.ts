import { migrateStore } from './migrations';
import { resolveEffectiveProfile } from './schema';
import type { StateSnapshot } from './messages';

/**
 * Builds a render-ready state snapshot straight from a raw stored value.
 * Used by popup/options/content listeners so state changes apply immediately
 * without a background roundtrip (including while the SW is restarting).
 */
export function snapshotFromRawStore(raw: unknown): StateSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const store = migrateStore(raw);
    return { store, effectiveProfile: resolveEffectiveProfile(store) };
  } catch {
    return null;
  }
}
