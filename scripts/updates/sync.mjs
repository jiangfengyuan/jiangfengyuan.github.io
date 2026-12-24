import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collect } from './github.mjs';
import { curate, combine } from './curate.mjs';
import { projects } from './sources.mjs';

const snapshot = fileURLToPath(new URL('../../src/data/github-updates.json', import.meta.url));
const manual = fileURLToPath(new URL('../../src/data/updates.json', import.meta.url));
const read = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function synchronize(current, original, options = {}) {
  const next = {};
  const failures = [];
  let changed = false;
  for (const project of Object.keys(projects)) {
    const previous = current[project];
    next[project] = previous;
    try {
      const batch = await collect(project, previous, options);
      if (!batch) {
        options.log?.(project + ': no changes');
        continue;
      }
      const notes = combine(
        batch.incremental ? previous.notes : [],
        curate(project, batch, original),
      );
      if (!notes.length) throw new Error('Missing milestone history');
      next[project] = { head: batch.head, versions: batch.versions, notes };
      if (JSON.stringify(notes) !== JSON.stringify(previous?.notes)) changed = true;
      options.log?.(
        project + ': ' + batch.commits.length + ' commits checked, ' + notes.length + ' notes',
      );
    } catch (error) {
      failures.push(project);
      options.log?.('::warning::' + project + ': ' + error.message);
    }
  }
  if (
    failures.length &&
    (options.full ||
      failures.some((id) => !current[id]) ||
      failures.length === Object.keys(projects).length)
  ) {
    throw new Error('No snapshot written. Unavailable: ' + failures.join(', '));
  }
  // 不写运行时间。没有新内容时连游标也不提交，避免官网自己触发下一次更新。
  return { changed, failures, data: changed ? next : current };
}

if (import.meta.main) {
  const full = process.argv.includes('--full');
  const prior = await read(snapshot).catch((error) => {
    if (error.code === 'ENOENT' && full) return {};
    throw error;
  });
  const result = await synchronize(prior, await read(manual), { full, log: console.log });
  if (result.changed && !process.argv.includes('--dry-run')) {
    const temporary = snapshot + '.next';
    await writeFile(temporary, JSON.stringify(result.data, null, 2) + '\n');
    await rename(temporary, snapshot);
  }
  console.log(result.changed ? 'Project notes changed' : 'No changes to publish');
}
