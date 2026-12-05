import assert from 'node:assert/strict';
import { weeklySummary } from './src/weekly-review.mjs';
import { validateBackupStore, restoreBackupStore } from './src/backup.mjs';

const dates = ['2026-12-05','2026-12-04','2026-12-03','2026-12-02','2026-12-01','2026-11-30','2026-11-29'];
assert.deepEqual(weeklySummary(dates, [{history: ['2026-12-05','2026-12-05','2026-11-28']}], [{history:['2026-12-05','2026-12-04']}, {history:[]}]), {tasks:1, routineMarks:2, possible:14, consistency:14});
assert.equal(weeklySummary(dates).consistency, null);
assert.deepEqual(validateBackupStore({'tasksh.theme.v1':'dark','tasksh.tasks.v1':'[]','tasksh.deviceid.v1':'id'}, ['tasksh.deviceid.v1']), [['tasksh.theme.v1','dark'],['tasksh.tasks.v1','[]']]);
assert.throws(() => validateBackupStore({'tasksh.tasks.v1':'{bad'}));
assert.throws(() => validateBackupStore({'tasksh.tasks.v1':'{}'}));
assert.throws(() => validateBackupStore({'tasksh.weekly-review.v1':'{}'}));
assert.throws(() => validateBackupStore({'tasksh.tasks.v1':[]}));
const values = new Map([['tasksh.tasks.v1','old']]);
let failed = false;
const storage = {getItem:k => values.has(k) ? values.get(k) : null, setItem(k,v) { if (k === 'tasksh.routines.v1' && !failed) { failed = true; throw new Error('quota'); } values.set(k,v); }, removeItem:k => values.delete(k)};
assert.throws(() => restoreBackupStore(storage, [['tasksh.tasks.v1','new'], ['tasksh.routines.v1','[]']]), /previous data restored/);
assert.equal(values.get('tasksh.tasks.v1'), 'old');
assert.equal(restoreBackupStore(storage, [['tasksh.tasks.v1','new']]), 1);
console.log('weekly review and backup tests passed');
