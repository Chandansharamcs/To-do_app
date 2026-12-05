// Validate the entire v2 store before touching localStorage. Device IDs are
// installation-specific and must never be restored from another device.
export function validateBackupStore(store, excluded = []) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) throw new Error('invalid backup store');
  const entries = Object.entries(store).filter(([key]) => key.startsWith('tasksh.') && !excluded.includes(key));
  if (!entries.length) throw new Error('empty backup store');
  // Other keys include raw theme IDs, API keys and version strings. Preserve
  // unknown keys for forwards compatibility rather than assuming JSON.
  const arrays = new Set(['tasks', 'routines', 'vaulthabits', 'projects', 'notes', 'habits', 'goodhabits', 'badhabits', 'rewards', 'inventory'].map(k => `tasksh.${k}.v1`));
  for (const [key, value] of entries) {
    if (typeof value !== 'string') throw new Error(`invalid value for ${key}`);
    if (arrays.has(key)) {
      let parsed;
      try { parsed = JSON.parse(value); } catch { throw new Error(`invalid JSON for ${key}`); }
      if (!Array.isArray(parsed) || parsed.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error(`invalid data for ${key}`);
    }
    if (key === 'tasksh.weekly-review.v1') {
      let plan; try { plan = JSON.parse(value); } catch { throw new Error('invalid weekly plan'); }
      if (typeof plan !== 'string') throw new Error('invalid weekly plan');
    }
  }
  return entries;
}

// Best-effort rollback protects the existing store from quota/write failures.
export function restoreBackupStore(storage, entries) {
  const previous = entries.map(([key]) => [key, storage.getItem(key)]);
  try {
    for (const [key, value] of entries) {
      storage.setItem(key, value);
      if (storage.getItem(key) !== value) throw new Error('verification failed');
    }
  } catch (error) {
    let rollbackFailed = false;
    for (const [key, value] of previous) {
      try { if (value === null) storage.removeItem(key); else storage.setItem(key, value); }
      catch { rollbackFailed = true; }
    }
    throw new Error(rollbackFailed ? 'restore failed; rollback incomplete, check your data' : 'restore failed; previous data restored');
  }
  return entries.length;
}
