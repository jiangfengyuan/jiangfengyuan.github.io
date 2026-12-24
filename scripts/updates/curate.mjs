import { milestones } from './milestones.mjs';
import { classify, releaseCopy } from './rules.mjs';
import { calendarDay, localized, projectURL } from './sources.mjs';

function source(href, label = localized('GitHub 来源', 'GitHub source')) {
  return { href, label };
}

function timing(at) {
  return { date: calendarDay(at), at };
}

// 一项改动有提交、合并和版本三个凭据时，沿用同一条记录。
function collectMerges({ commits, historical, pulls = [] }, candidates, project) {
  const graph = new Map(commits.map((c) => [c.sha, c]));
  const related = new Map();
  for (const pull of pulls) {
    const entry = graph.get(pull.sha);
    if (!entry) continue;
    const url = projectURL(project) + '/pull/' + pull.number;
    const [left, right] = entry.parents;
    const reachable = (start, exclude = new Set()) => {
      const result = new Set();
      const pending = [start];
      while (pending.length) {
        const id = pending.pop();
        if (result.has(id) || !graph.has(id) || exclude.has(id)) continue;
        result.add(id);
        pending.push(...graph.get(id).parents);
      }
      return result;
    };
    const members = right
      ? Array.from(reachable(right, reachable(left))).filter((id) => candidates.has(id))
      : [];
    if (candidates.has(entry.sha)) members.push(entry.sha);
    if (members.length) {
      for (const id of members) {
        const row = candidates.get(id);
        Object.assign(row, timing(pull.at));
        if (row.kind !== 'brief')
          row.links.push(source(url, localized('合并记录', 'Pull request')));
      }
      if (members.length === 1) related.set(entry.sha, members[0]);
      continue;
    }
    if (historical.has(entry.sha)) continue;
    // 提交标题过于简略时才尝试使用已合并的 PR 标题。
    const summary = classify(project, pull.title);
    if (summary)
      candidates.set(entry.sha, {
        project,
        id: 'gh-' + project + '-pr-' + pull.number,
        ...timing(pull.at),
        ...summary,
        links: [source(url)],
      });
  }
  return related;
}

export function curate(project, batch, original = []) {
  const root = projectURL(project);
  const candidates = new Map();
  const { commits, historical, releases } = batch;
  const established = new Set(original.flatMap((u) => u.links.map((link) => link.href)));
  for (const c of commits) {
    const ref = root + '/commit/' + c.sha;
    if (established.has(ref)) continue;
    const key = c.sha.slice(0, 12);
    const copy = historical.has(c.sha) ? milestones[project][key] : classify(project, c.message);
    if (!copy) continue;
    candidates.set(c.sha, {
      id: 'gh-' + project + '-' + key,
      project,
      ...timing(c.date),
      ...copy,
      links: [source(ref)],
    });
  }
  const merged = collectMerges(batch, candidates, project);
  const published = [];
  for (const release of releases) {
    const copy = releaseCopy(project, release);
    if (!copy) continue;
    const url = root + '/releases/tag/' + encodeURIComponent(release.tag_name);
    if (established.has(url)) continue;
    const target = merged.get(release.target) ?? release.target;
    const existing = candidates.get(target);
    const item = {
      project,
      id: 'gh-' + project + '-release-' + release.id,
      ...timing(release.published_at),
      ...copy,
      links: [source(url, localized('GitHub 版本记录', 'GitHub release'))],
    };
    if (existing && copy.kind !== 'brief') {
      item.id = existing.id;
      if (existing.body) item.body = existing.body;
      item.links.push(...existing.links);
      candidates.delete(target);
    }
    published.push(item);
  }
  return [...published, ...candidates.values()];
}

// 同项目同日的相同变化只出现一次，保留原有锚点。不同的功能即使同日提交也各自保留。
export function combine(existing, incoming) {
  const rows = new Map();
  for (const item of [...existing, ...incoming]) {
    const key = ['release', 'preview'].includes(item.kind)
      ? item.id
      : [item.project, item.date, item.kind, item.title.en].join(' / ');
    if (!rows.has(key) || item.at < rows.get(key).at) rows.set(key, item);
  }
  return Array.from(rows.values()).sort((a, b) => b.at.localeCompare(a.at));
}
