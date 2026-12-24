// 每个仓库的首批人工核对边界。以提交图而不是日期区分新旧，避免时区和重放造成漏收。
export const owner = 'jiangfengyuan';
export const projects = {
  website: {
    repo: 'jiangfengyuan.github.io',
    baseline: 'eb9f595b6451afc2921c49f9e2a635630af756e3',
    archive: 'dc86447ae61ec4a91fd256178d567d7fb80df94a',
  },
  flash: { repo: 'Project-FLASH', baseline: '5a533bf4a64b63c0c2f4d75549cbbd8a6d8f4ec9' },
  republica: { repo: 'Cloud-Republica', baseline: '8bca14695e638f862eb68791a76a9cca4b5ab0b4' },
  opennook: { repo: 'OpenNook', baseline: '90ff6c488a951bea5f7deb0daecbeb05773060aa' },
  simulator: {
    repo: 'Simulator',
    baseline: 'c46af1a98a8fed2e67bd05854e62724cbedd4bbac036186f45b41933581fe0d9',
  },
};

export function projectURL(project) {
  return 'https://github.com/' + owner + '/' + projects[project].repo;
}

export function localized(zh, en) {
  return { zh, en };
}

export function headline(zh, en, detailZh, detailEn) {
  return { kind: 'progress', title: localized(zh, en), body: localized(detailZh, detailEn) };
}

export function brief(zh, en) {
  return { kind: 'brief', title: localized(zh, en) };
}

// 官网旧文、浏览器和 CI 统一使用东八区日历日。
export function calendarDay(iso) {
  if (typeof iso !== 'string' || !iso.endsWith('Z')) throw new Error('Invalid GitHub timestamp');
  return new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);
}

export function assertSha(sha) {
  if (typeof sha !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha)) {
    throw new Error('Invalid GitHub commit ID');
  }
  return sha;
}
