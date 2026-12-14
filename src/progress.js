// Saved progress: completed levels (by name) and the sound setting, in localStorage.
// The game may be open in several tabs. Each write merges with what is stored at that moment, so a
// tab with an old copy can never erase a level another tab has completed: completions are only added.
export const STORE_KEY = 'slovo-zakon:v2'; // progress keyed by level name
export const OLD_STORE_KEY = 'slovo-zakon:v1'; // v1 stored indices of the first 17 levels

/** Reads the stored progress. `firstChapter` is chapter 1's level list (for the v1 format). */
export function readProgress(storage, firstChapter) {
  try {
    const raw = storage.getItem(STORE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return { done: new Set(p.done || []), muted: !!p.muted };
    }
    const old = JSON.parse(storage.getItem(OLD_STORE_KEY) || '{}');
    return { done: new Set((old.done || []).map((i) => firstChapter[i]?.name).filter(Boolean)), muted: !!old.muted };
  } catch {
    return { done: new Set(), muted: false };
  }
}

/** Adds the stored completions to `progress.done` (another tab may have won levels meanwhile). */
export function mergeStored(storage, progress, firstChapter) {
  for (const name of readProgress(storage, firstChapter).done) progress.done.add(name);
  return progress;
}

/** Saves `progress` merged onto the latest stored copy; `muted` is this tab's current choice. */
export function writeProgress(storage, progress, firstChapter) {
  mergeStored(storage, progress, firstChapter);
  try {
    storage.setItem(STORE_KEY, JSON.stringify({ done: [...progress.done], muted: !!progress.muted }));
  } catch { /* storage unavailable: progress lives for this session only */ }
  return progress;
}
