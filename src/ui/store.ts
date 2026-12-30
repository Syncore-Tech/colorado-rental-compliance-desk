/** Keeps the app state in this browser's localStorage. Nothing leaves the machine. */
import type { IsoDate } from '../lib/dates';
import { sampleState } from '../lib/seed';
import type { AppState } from '../lib/types';

export const STORAGE_KEY = 'rental-compliance-desk';
const BACKUP_KEY = `${STORAGE_KEY}-unreadable-backup`;

function parseState(raw: string): AppState | null {
  try {
    const data = JSON.parse(raw) as Partial<AppState> | null;
    return data?.version === 1 && Array.isArray(data.applications) && Array.isArray(data.log)
      ? (data as AppState)
      : null;
  } catch {
    return null;
  }
}

export interface LoadResult {
  state: AppState;
  warning: string | null;
}

export function loadState(today: IsoDate): LoadResult {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      state: sampleState(today),
      warning: 'This browser is blocking local storage, so changes will not be saved.',
    };
  }
  if (raw === null) return { state: sampleState(today), warning: null };

  const state = parseState(raw);
  if (state) return { state, warning: null };

  // Never overwrite records we can't read: keep the original text aside.
  try {
    localStorage.setItem(BACKUP_KEY, raw);
  } catch {
    // Storage is full; the original stays under STORAGE_KEY until the next save.
  }
  return {
    state: sampleState(today),
    warning: `Saved data could not be read, so sample data is shown. The original was kept in local storage under “${BACKUP_KEY}”.`,
  };
}

/** Throws when the browser refuses to store the data (blocked or full). */
export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
