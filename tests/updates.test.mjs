import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { latestByProject, mergeNotes } from '../src/data/project-notes.ts';
import { projectsSchema, updatesSchema } from '../src/data/schemas.ts';
import catalog from '../src/data/projects.json' with { type: 'json' };
import snapshot from '../src/data/github-updates.json' with { type: 'json' };
import manual from '../src/data/updates.json' with { type: 'json' };
import { calendarDay, owner, projects, projectURL } from '../scripts/updates/sources.mjs';
import { ancestors, collect } from '../scripts/updates/github.mjs';
import { classify, releaseCopy } from '../scripts/updates/rules.mjs';
import { combine, curate } from '../scripts/updates/curate.mjs';
import { synchronize } from '../scripts/updates/sync.mjs';

const generated = Object.values(snapshot).flatMap(({ notes }) => notes);
const keys = ['website', 'flash', 'republica', 'opennook', 'simulator'];
const day = '2026-12-23T04:00:00Z';
const sha = (n) => n.toString(16).padStart(12, '0') + 'a'.repeat(28);
const commit = (n, message, date = day, parents = []) => ({ sha: sha(n), message, date, parents });
const batch = (commits, releases = []) => ({ commits, releases, historical: new Set() });
const release = (tag, overrides = {}) => ({
  id: 123,
  tag_name: tag,
  published_at: day,
  updated_at: day,
  prerelease: false,
  draft: false,
  ...overrides,
});

test('every tracked repository has one bilingual work page and a matched GitHub link', () => {
  const works = projectsSchema.parse(catalog);
  assert.equal(new Set(works.map((work) => work.href)).size, works.length);
  const linked = works.filter((work) => work.github);
  assert.deepEqual(linked.map((work) => work.id).sort(), [...keys].sort());
  for (const work of linked) {
    assert.equal(work.github, projectURL(work.id));
    assert.ok(work.action);
    assert.equal(work.features.length, 3);
    assert.match(work.href, /^\/(?:flash|republica|projects\/[a-z0-9-]+)\/$/);
  }
  assert.throws(() => projectsSchema.parse([...catalog.slice(1), catalog[1]]));
  assert.equal(works.find((work) => work.id === 'dhgt').href, '/dhgt/');
});

test('the archive contains sourced bilingual milestones from each history, including the old site', () => {
  assert.deepEqual(Object.keys(snapshot), keys);
  assert.deepEqual(Object.keys(projects), keys);
  assert.ok(generated.some((n) => n.id === 'gh-website-c9bc88c42f55'));
  assert.equal(generated.find((n) => n.id === 'gh-website-f235c6426f5d')?.date, '2026-05-03');
  assert.equal(generated.find((n) => n.id === 'gh-website-4dfd92801b7a')?.date, '2026-09-30');
  assert.equal(generated.find((n) => n.id === 'gh-website-ab971cf0c6e8')?.date, '2026-10-24');
  for (const project of keys) {
    const { notes } = snapshot[project];
    assert.ok(notes.length);
    assert.deepEqual(notes, combine([], notes));
    for (const note of notes) {
      assert.equal(note.project, project);
      assert.equal(note.date, calendarDay(note.at));
      assert.ok(note.title.zh && note.title.en);
      assert.equal(Boolean(note.body?.zh && note.body?.en), note.kind !== 'brief');
      assert.ok(note.links.every((l) => l.href.startsWith(projectURL(project) + '/')));
    }
  }
  assert.ok(generated.some((n) => n.links.some((l) => /\/commit\/[0-9a-f]{64}$/.test(l.href))));
  assert.ok(!generated.some((n) => n.links.some((l) => l.href.endsWith('/releases/tag/test'))));
  for (const note of generated.filter((n) =>
    n.links.some((l) => l.href.endsWith('/Android-v0.1.0-Alpha')),
  ))
    assert.equal(note.kind, 'preview');
});

test('homepage matches the newest full entry per project, leaving briefs and DHGT in the archive', () => {
  const archive = updatesSchema.parse(mergeNotes(manual, generated));
  const home = latestByProject(archive);
  assert.deepEqual(home.map((n) => n.project).sort(), [...keys].sort());
  assert.equal(archive.filter((n) => n.kind === 'manual').length, manual.length);
  assert.ok(archive.some((n) => n.id === 'flash-paper-alpha1'));
  assert.ok(archive.some((n) => n.id === 'republica-progress'));
  assert.ok(archive.some((n) => n.project === 'dhgt'));
  for (const note of home) {
    assert.equal(
      note,
      archive.find((n) => n.project === note.project && n.kind !== 'brief'),
    );
    assert.ok(note.body);
  }
  const brief = { ...home[0], kind: 'brief', body: undefined };
  assert.deepEqual(latestByProject([brief, ...archive]), home);
  assert.deepEqual(latestByProject([brief]), []);
});

test('manual sources take priority and duplicate anchors or off-list sources fail validation', () => {
  const a = generated[0];
  const written = { ...a, id: 'author', kind: 'manual' };
  assert.deepEqual(mergeNotes([written], [a]), [written]);
  assert.throws(() => updatesSchema.parse([a, a]));
  const offList = {
    ...a.links[0],
    href: 'https://github.com/other/Project-FLASH/commit/' + sha(1),
  };
  assert.throws(() => updatesSchema.parse([{ ...a, links: [offList] }]));
  assert.throws(() =>
    updatesSchema.parse([{ ...a, kind: 'brief', body: { zh: '误报', en: 'Unverified' } }]),
  );
  assert.throws(() => updatesSchema.parse([{ ...a, kind: 'progress', body: undefined }]));
});

test('bilingual templates require clear evidence and do not expose original text', () => {
  assert.equal(classify('flash', 'feat(mac): add full-text search (#3)').title.zh, '全文搜索');
  assert.equal(classify('flash', '新增全文搜索。').title.en, 'Full-text search');
  assert.equal(classify('flash', 'feat: add weekly review').title.zh, '周回顾');
  assert.equal(classify('republica', '新增对局回放').title.en, 'Game replays');
  assert.equal(classify('opennook', 'feat: add clipboard history').title.zh, '剪贴板历史');
  assert.equal(classify('simulator', '新增剧本编辑器').title.en, 'Scenario editor');
  const catalogChange = 'feat: add GitHub project catalog and restore paper return transitions';
  const note = classify('website', catalogChange);
  assert.equal(note.kind, 'progress');
  assert.match(note.body.zh, /OpenNook、MimiEnterprise/);
  assert.match(note.body.en, /Return home from Flash/);
  assert.equal(classify('website', 'docs: ' + catalogChange), undefined);
  assert.notEqual(classify('flash', catalogChange)?.title?.en, note.title.en);
  assert.equal(
    classify('website', 'feat: add bilingual GitHub project updates and history').kind,
    'progress',
  );
  assert.equal(
    classify('website', "feat: refine Hayden's bilingual pages and add paper transitions").kind,
    'progress',
  );
  assert.equal(classify('flash', 'fix: crash on startup').kind, 'progress');
  for (const title of [
    'docs: add keyboard shortcuts',
    'feat: add dark mode tests',
    'feat(ci): add full-text search',
    'chore: sync GitHub project notes',
    'feat: prepare offline mode',
    'revert: add dark mode',
    '计划新增自动保存',
    '新增搜索测试用例',
    'unrecognized',
    'release: candidate',
  ]) {
    assert.equal(classify('flash', title), undefined, title);
  }
  assert.notEqual(classify('simulator', 'feat: add undo a play')?.kind, 'progress');
  assert.notEqual(classify('website', 'feat: add search filters button')?.kind, 'progress');
  const fallback = classify('flash', 'fix: improve search <b>PRIVATE</b>\nDo not publish this');
  assert.deepEqual(fallback, { kind: 'brief', title: { zh: '搜索', en: 'Search' } });
});

test('preview labels override incorrect release flags and unknown versions stay neutral', () => {
  for (const tag of [
    'Android-v0.1.0-Alpha',
    'v2.0-beta.2',
    'v2.0-rc.1',
    'v1.2.0-nightly',
    'v2.1-preview',
  ]) {
    assert.equal(releaseCopy('flash', release(tag)).kind, 'preview', tag);
  }
  assert.equal(releaseCopy('flash', release('v1.2.3', { prerelease: true })).kind, 'preview');
  assert.equal(releaseCopy('flash', release('v1.2.3', { draft: true })), undefined);
  assert.equal(releaseCopy('flash', release('v1.2.3', { published_at: null })), undefined);
  assert.equal(releaseCopy('website', release('test')), undefined);
  assert.equal(releaseCopy('flash', release('v1.2.3')).kind, 'release');
  const generic = releaseCopy('flash', release('unversioned', { name: 'private detail 2.0' }));
  assert.equal(generic.kind, 'brief');
  assert.doesNotMatch(JSON.stringify(generic), /private|2\.0/);
});

test('same-day changes sort by time, with stable anchors across full and incremental runs', () => {
  assert.equal(calendarDay('2026-12-31T16:00:00Z'), '2027-01-01');
  assert.throws(() => calendarDay('2026-03-01'));
  const previous = curate('flash', batch([commit(1, '新增日历视图')]));
  const delta = curate(
    'flash',
    batch([
      commit(3, '新增日历视图', '2026-12-23T07:00:00Z'),
      commit(2, '新增自动保存', '2026-12-23T06:00:00Z'),
    ]),
  );
  const entries = combine(previous, delta);
  assert.deepEqual(entries, combine([], [...delta, ...previous]));
  assert.deepEqual(
    entries.map((n) => n.title.en),
    ['Autosave', 'Calendar view'],
  );
  assert.equal(entries[1].id, previous[0].id);
  assert.deepEqual(curate('flash', batch([commit(1, '新增日历视图')]), previous), []);
});

test('merged PR, commit and release coalesce and preserve the original entry ID', () => {
  const first = commit(1, 'feat: add full-text search');
  const merge = commit(2, 'Merge pull request #7 from author/topic\n\nAdd full-text search', day, [
    sha(0),
    sha(1),
  ]);
  const pulls = [
    { number: 7, sha: sha(2), at: '2026-12-23T05:00:00Z', title: 'Add full-text search' },
  ];
  const merged = curate('flash', { ...batch([merge, first]), pulls });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].at, pulls[0].at);
  const [published] = curate('flash', {
    ...batch(
      [merge, first],
      [release('v1.0', { target: sha(2), published_at: '2026-12-23T06:00:00Z' })],
    ),
    pulls,
  });
  assert.equal(published.kind, 'release');
  assert.equal(published.id, merged[0].id);
  assert.equal(published.links.length, 3);
  assert.deepEqual(published.body, merged[0].body);
  const fallback = curate('flash', { ...batch([merge, commit(1, 'small change')]), pulls });
  assert.equal(fallback.length, 1);
  assert.ok(fallback[0].links[0].href.endsWith('/pull/7'));
});

test('a disconnected historical branch stays separate and missing parents fail closed', () => {
  const items = [commit(1, 'old'), commit(2, 'public', day, [sha(1)]), commit(3, 'parallel')];
  assert.deepEqual(ancestors(items, [sha(2)]), new Set([sha(2), sha(1)]));
  assert.throws(() => ancestors(items.slice(1), [sha(2)]), /Incomplete history/);
});

function apiCommit(id, parents = [], message = 'feat: add full-text search') {
  return {
    sha: id,
    parents: parents.map((sha) => ({ sha })),
    commit: { message, committer: { date: day } },
  };
}

// 模拟 GitHub 返回的分页结果，测试时不联网、不用令牌。
function api(changes = {}) {
  return async (path) => {
    const [repo] = path.split('/');
    const key = keys.find((k) => projects[k].repo === repo);
    const {
      head = projects[key].baseline,
      commits = [],
      releases = [],
      pulls = [],
      offline = false,
      comparison = {},
      info = {},
      history = [],
      target = head,
    } = changes[key] ?? {};
    if (offline) throw new Error('rate limited');
    if (path === repo)
      return { full_name: owner + '/' + repo, private: false, default_branch: 'main', ...info };
    const url = new URL('https://api.github.com/' + path);
    const perPage = Number(url.searchParams.get('per_page'));
    const page = Number(url.searchParams.get('page'));
    const slice = (items) => items.slice((page - 1) * perPage, page * perPage);
    if (path.startsWith(repo + '/releases?')) return slice(releases);
    if (path.startsWith(repo + '/pulls?state=closed&base=main&')) return slice(pulls);
    if (path.startsWith(repo + '/compare/')) {
      assert.ok(path.includes('...' + head + '?'));
      return {
        status: 'ahead',
        behind_by: 0,
        total_commits: commits.length,
        commits: slice(commits),
        ...comparison,
      };
    }
    if (path.startsWith(repo + '/commits?')) {
      if (perPage === 1) return [{ sha: url.searchParams.get('sha') === 'main' ? head : target }];
      assert.equal(url.searchParams.get('sha'), head);
      return slice(history);
    }
    assert.fail('Unexpected endpoint: ' + path);
  };
}

test('unchanged refs avoid loading history and comparisons over 100 commits paginate', async () => {
  const head = projects.opennook.baseline;
  const previous = { head, versions: [] };
  assert.equal(await collect('opennook', previous, { get: api() }), null);
  const commits = Array.from({ length: 101 }, (_, i) => apiCommit(sha(i + 1), [i ? sha(i) : head]));
  const result = await collect('opennook', previous, {
    get: api({ opennook: { head: sha(101), commits } }),
  });
  assert.equal(result.incremental, true);
  assert.equal(result.commits.length, 101);
  assert.equal(result.commits.at(-1).sha, sha(1));
  assert.equal(result.commits[0].sha, sha(101));
});

test('reject private or renamed repositories, divergent branches and incomplete pages', async () => {
  const previous = { head: projects.opennook.baseline, versions: [] };
  const changes = { head: sha(1), commits: [apiCommit(sha(1), [previous.head])] };
  for (const invalid of [
    { info: { private: true } },
    { info: { full_name: 'other/OpenNook' } },
    { comparison: { behind_by: 1, status: 'diverged' } },
    { comparison: { total_commits: 2 } },
    { commits: [apiCommit(sha(1), [sha(0)])] },
    { commits: [...changes.commits, ...changes.commits] },
    { head: 'not-a-sha' },
    { releases: [{ id: 1 }] },
  ]) {
    await assert.rejects(() =>
      collect('opennook', previous, { get: api({ opennook: { ...changes, ...invalid } }) }),
    );
  }
});

test('an edited release rebuilds that history even with an unchanged branch', async () => {
  const head = projects.opennook.baseline;
  const version = release('v1.0.0', { prerelease: true });
  const change = { releases: [version], history: [apiCommit(head)] };
  const result = await collect(
    'opennook',
    { head, versions: [] },
    { get: api({ opennook: change }) },
  );
  assert.equal(result.incremental, false);
  assert.equal(result.releases[0].target, head);
  assert.equal(curate('opennook', result)[0].kind, 'preview');
  const retracted = await collect('opennook', result, {
    get: api({ opennook: { ...change, releases: [] } }),
  });
  assert.deepEqual(retracted.versions, []);
  assert.equal(curate('opennook', retracted)[0].kind, 'progress');
});

test('a failing repository keeps its last successful snapshot while other projects advance', async () => {
  const current = Object.fromEntries(
    keys.map((key) => [key, { ...snapshot[key], versions: [], head: projects[key].baseline }]),
  );
  const delta = {
    head: sha(1),
    commits: [apiCommit(sha(1), [current.opennook.head], '新增剪贴板历史')],
  };
  const options = { get: api({ flash: { offline: true }, opennook: delta }) };
  const result = await synchronize(current, manual, options);
  assert.equal(result.changed, true);
  assert.deepEqual(result.failures, ['flash']);
  assert.equal(result.data.flash, current.flash);
  assert.equal(result.data.opennook.head, sha(1));
  assert.ok(result.data.opennook.notes.some((n) => n.title.zh === '剪贴板历史'));
  assert.equal((await synchronize(result.data, manual, options)).changed, false);
  const offline = async () => {
    throw new Error('unavailable');
  };
  await assert.rejects(() => synchronize(current, manual, { get: offline }), /No snapshot written/);
  await assert.rejects(
    () => synchronize(current, manual, { ...options, full: true }),
    /No snapshot written/,
  );
});

test('the snapshot commit never causes a new publication or a cursor-only diff', async () => {
  const current = Object.fromEntries(
    keys.map((key) => [key, { ...snapshot[key], versions: [], head: projects[key].baseline }]),
  );
  const get = api({
    website: {
      head: sha(1),
      commits: [apiCommit(sha(1), [current.website.head], 'chore: sync GitHub project notes')],
    },
  });
  const result = await synchronize(current, manual, { get });
  assert.equal(result.changed, false);
  assert.equal(result.data, current);
});

test('Pages runs every six hours and only the post-deploy snapshot job can write the repository', () => {
  const config = parse(
    readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8'),
  );
  assert.equal(config.on.schedule[0].cron, '17 */6 * * *');
  assert.equal(config.permissions.contents, 'read');
  assert.deepEqual(
    Object.keys(config.jobs).filter((key) => config.jobs[key].permissions?.contents === 'write'),
    ['save-notes'],
  );
  const save = config.jobs['save-notes'];
  assert.ok(save.needs.includes('deploy'));
  assert.match(save.if, /needs\.deploy\.result == 'success'/);
  assert.match(save.if, /changes == 'true'/);
  assert.match(config.jobs.deploy.if, /changes != 'false'/);
  assert.match(save.steps.at(-1).run, /git add -- src\/data\/github-updates\.json/);
  assert.doesNotMatch(save.steps.at(-1).run, /--force/);
});

test('a missed run and an unsuccessful deployment are replayed from the published snapshot', async () => {
  const start = Object.fromEntries(
    keys.map((key) => [key, { ...snapshot[key], versions: [], head: projects[key].baseline }]),
  );
  const commits = [
    apiCommit(sha(1), [start.flash.head], 'feat: add weekly review'),
    apiCommit(sha(2), [sha(1)], 'chore: sync GitHub project notes'),
    apiCommit(sha(3), [sha(2)], '新增日历视图'),
  ];
  const get = api({ flash: { head: sha(3), commits } });
  const before = JSON.stringify(start);
  const candidate = await synchronize(start, manual, { get });
  assert.equal(candidate.data.flash.notes.length, start.flash.notes.length + 2);
  // 发布中断时丢弃候选快照，下一轮必须得出完全相同的内容。
  assert.equal(JSON.stringify(start), before);
  const retried = await synchronize(start, manual, { get });
  assert.deepEqual(retried, candidate);
  const next = await synchronize(retried.data, manual, { get });
  assert.equal(next.changed, false);
  assert.equal(next.data, retried.data);
});

test('only a merged pull request on the default branch can supply a missing summary', async () => {
  const head = sha(1);
  const previous = { head: projects.opennook.baseline, versions: [] };
  const commits = [apiCommit(head, [previous.head], 'small change')];
  const pull = {
    id: 1,
    number: 8,
    merge_commit_sha: head,
    merged_at: day,
    title: 'Add clipboard history',
  };
  const get = api({
    opennook: {
      head,
      commits,
      pulls: [
        pull,
        { ...pull, id: 2, merged_at: null },
        { ...pull, id: 3, merge_commit_sha: sha(4) },
      ],
    },
  });
  const delta = await collect('opennook', previous, { get });
  assert.equal(delta.pulls.length, 1);
  const rows = curate('opennook', delta);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title.zh, '剪贴板历史');
  assert.equal(rows[0].links[0].href, projectURL('opennook') + '/pull/8');
});
