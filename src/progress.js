// Saved progress: completed levels (by name) and the sound setting, in localStorage.
// The game may be open in several tabs. Nothing here reads, changes and writes back a shared record:
// each win is its own key (`WON_PREFIX` + level name), only ever added, and the sound setting is its own
// key, written only when the player toggles it. So two tabs winning at the same moment both keep their win,
// and a win never touches the sound setting.
export const STORE_KEY = 'slovo-zakon:v2'; // older combined record { done: [names], muted }; read, never written
export const OLD_STORE_KEY = 'slovo-zakon:v1'; // v1 stored indices of the first 17 levels
export const WON_PREFIX = 'slovo-zakon:won:';
export const MUTE_KEY = 'slovo-zakon:muted';

/** Whether a `storage` event key is one of ours (null: the whole storage was cleared). */
export const isProgressKey = (key) => key === null || key === STORE_KEY || key === MUTE_KEY || key.startsWith(WON_PREFIX);

function storedKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) keys.push(storage.key(i));
  return keys;
}

/** Reads the stored progress. `firstChapter` is chapter 1's level list (for the v1 format). */
export function readProgress(storage, firstChapter) {
  const done = new Set();
  let muted = false;
  try {
    const raw = storage.getItem(STORE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      for (const name of p.done || []) done.add(name);
      muted = !!p.muted;
    } else {
      const old = JSON.parse(storage.getItem(OLD_STORE_KEY) || '{}');
      for (const i of old.done || []) if (firstChapter[i]?.name) done.add(firstChapter[i].name);
      muted = !!old.muted;
    }
  } catch { /* unreadable or damaged older record: the per-level keys below still count */ }
  try {
    for (const k of storedKeys(storage)) if (k?.startsWith(WON_PREFIX)) done.add(k.slice(WON_PREFIX.length));
    const m = storage.getItem(MUTE_KEY);
    if (m !== null) muted = m === '1';
  } catch { /* storage unavailable */ }
  return { done, muted };
}

/** Adds the stored completions to `progress.done` (another tab may have won levels meanwhile). */
export function mergeStored(storage, progress, firstChapter) {
  for (const name of readProgress(storage, firstChapter).done) progress.done.add(name);
  return progress;
}

/** Records one completed level, on its own key. */
export function saveWin(storage, progress, name) {
  progress.done.add(name);
  try {
    storage.setItem(WON_PREFIX + name, '1');
  } catch { /* storage unavailable: progress lives for this session only */ }
  return progress;
}

/** Records the player's sound choice, on its own key. */
export function saveMuted(storage, progress, muted) {
  progress.muted = !!muted;
  try {
    storage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch { /* storage unavailable */ }
  return progress;
}
