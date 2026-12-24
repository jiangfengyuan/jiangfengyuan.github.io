import { assertSha, calendarDay, owner, projects } from './sources.mjs';

const perPage = 100;

// 固定 API 和白名单仓库，既不跟随跳转，也不把令牌交给仓库返回的链接。
export async function request(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Hayden-Project-Notes' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch('https://api.github.com/repos/' + owner + '/' + path, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) {
        throw Object.assign(new Error('GitHub HTTP ' + response.status), {
          status: response.status,
        });
      }
      return await response.json();
    } catch (error) {
      if (attempt === 2 || error.status < 500) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
}

// 固定开始处的 SHA，再分页读取，避免同步期间新提交使分页偏移。
async function pages(get, path, property) {
  const all = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const data = await get(path + separator + 'per_page=' + perPage + '&page=' + page);
    if (
      property &&
      (data.status !== 'ahead' || data.behind_by !== 0 || !Number.isSafeInteger(data.total_commits))
    ) {
      throw new Error('Cannot verify a fast-forward comparison');
    }
    const items = property ? data[property] : data;
    if (!Array.isArray(items)) throw new Error('Invalid GitHub page');
    for (const item of items) {
      const key = item.sha ?? item.id;
      if (key == null || seen.has(key)) throw new Error('Invalid or repeated page');
      seen.add(key);
      all.push(item);
    }
    if (property && data.total_commits === all.length) break;
    if (items.length < perPage) {
      if (property && all.length !== data.total_commits) throw new Error('Incomplete comparison');
      break;
    }
  }
  return all;
}

function normalize(item) {
  if (typeof item.commit?.message !== 'string' || !Array.isArray(item.parents)) {
    throw new Error('Incomplete commit');
  }
  calendarDay(item.commit.committer?.date);
  return {
    sha: assertSha(item.sha),
    date: item.commit.committer.date,
    message: item.commit.message,
    parents: item.parents.map((p) => assertSha(p.sha)),
  };
}

// 在默认分支的提交图内核对合并记录。普通提交、压缩合并、自定义合并说明都可以关联。
async function mergedPulls(get, repo, ref, commits) {
  const ids = new Set(commits.map(({ sha }) => sha));
  const pulls = await pages(get, repo + '/pulls?state=closed&base=' + ref);
  return pulls
    .filter((p) => p.merged_at && ids.has(p.merge_commit_sha))
    .map((p) => {
      if (!Number.isSafeInteger(p.number) || p.number < 1 || typeof p.title !== 'string')
        throw new Error('Invalid merged pull request');
      calendarDay(p.merged_at);
      return { sha: p.merge_commit_sha, number: p.number, at: p.merged_at, title: p.title };
    });
}

// 历史边界以前的提交用已核对的双语条目。分叉或时间被改写时，不用日期猜测。
export function ancestors(commits, heads) {
  const index = new Map(commits.map((c) => [c.sha, c]));
  const pending = [...heads];
  const result = new Set();
  while (pending.length) {
    const sha = pending.pop();
    if (result.has(sha)) continue;
    const entry = index.get(sha);
    if (!entry) throw new Error('Incomplete history at ' + sha.slice(0, 12));
    result.add(sha);
    pending.push(...entry.parents);
  }
  return result;
}

export async function collect(project, previous, { full = false, get = request } = {}) {
  const { repo, baseline, archive } = projects[project];
  const info = await get(repo);
  if (
    info.private !== false ||
    !info.default_branch ||
    info.full_name.toLowerCase() !== (owner + '/' + repo).toLowerCase()
  ) {
    throw new Error('Expected a public project in the configured account');
  }
  const ref = encodeURIComponent(info.default_branch);
  const [latest] = await get(repo + '/commits?sha=' + ref + '&per_page=1');
  const head = assertSha(latest?.sha);
  const releases = (await pages(get, repo + '/releases')).filter((r) => !r.draft);
  // 版本可在没有任何新提交时单独修改、撤回或从预览转为发布。
  const versions = releases
    .map((r) => {
      if (
        !Number.isSafeInteger(r.id) ||
        typeof r.tag_name !== 'string' ||
        !r.tag_name.trim() ||
        typeof r.prerelease !== 'boolean' ||
        r.draft !== false
      )
        throw new Error('Invalid release');
      calendarDay(r.published_at);
      calendarDay(r.updated_at);
      return r.id + '@' + r.updated_at;
    })
    .sort();
  if (!full && previous && JSON.stringify(previous.versions) === JSON.stringify(versions)) {
    if (head === previous.head) return null;
    const base = assertSha(previous.head);
    const commits = (await pages(get, repo + '/compare/' + base + '...' + head, 'commits')).map(
      normalize,
    );
    if (!commits.length || commits.at(-1).sha !== head)
      throw new Error('Cannot verify latest commit');
    // GitHub Compare 只有沿用原来提交图时才能作为增量。分支回退时保留旧快照。
    const connected = new Set([base]);
    for (const c of commits) if (c.parents.some((p) => connected.has(p))) connected.add(c.sha);
    if (!connected.has(head)) throw new Error('Diverging history. Verify before rebuilding');
    return {
      head,
      versions,
      pulls: await mergedPulls(get, repo, ref, commits),
      commits: commits.reverse(),
      historical: new Set(),
      releases: [],
      incremental: true,
    };
  }
  const commits = [];
  for (const sha of [head, archive].filter(Boolean)) {
    const batch = (await pages(get, repo + '/commits?sha=' + sha)).map(normalize);
    if (batch[0]?.sha !== sha) throw new Error('Unexpected history head');
    commits.push(...batch);
  }
  const all = Array.from(new Map(commits.map((c) => [c.sha, c])).values());
  const historical = ancestors(all, [baseline, archive].filter(Boolean));
  const visible = ancestors(all, [head]);
  if (!visible.has(baseline) || (!full && previous && !visible.has(previous.head))) {
    throw new Error('Diverging history. Verify before rebuilding');
  }
  for (const release of releases) {
    const tag = encodeURIComponent(release.tag_name);
    const [target] = await get(repo + '/commits?sha=' + tag + '&per_page=1');
    release.target = assertSha(target?.sha);
  }
  const pulls = await mergedPulls(get, repo, ref, all);
  return { head, versions, commits: all, historical, releases, pulls, incremental: false };
}
