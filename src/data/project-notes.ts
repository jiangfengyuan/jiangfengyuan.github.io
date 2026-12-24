// 作品目录和动态共用项目名称。DHGT 保留旧文，首页动态只列五个在同步的项目。
export const projectNames = {
  flash: { zh: 'Flash 一闪', en: 'Flash' },
  opennook: { zh: 'OpenNook', en: 'OpenNook' },
  republica: { zh: 'Cloud Republic', en: 'Cloud Republic' },
  simulator: { zh: 'MimiEnterprise', en: 'MimiEnterprise' },
  website: { zh: 'Hayden 官网', en: 'Hayden’s site' },
  dhgt: { zh: 'DHGT', en: 'DHGT' },
} as const;

export const noteKinds = {
  progress: { zh: '开发进展', en: 'In development' },
  site: { zh: '网站更新', en: 'Site update' },
  release: { zh: '正式发布', en: 'Release' },
  preview: { zh: '测试版', en: 'Preview' },
  brief: { zh: '简讯', en: 'Brief' },
} as const;

type Note = {
  project: string;
  date: string;
  at?: string;
  kind?: string;
  links: { href: string }[];
};

// 即使编辑后来手写了相同进展，也保留原文、原锚点和已有的项目入口。
export function mergeNotes<M extends Note, G extends Note>(manual: M[], generated: G[]) {
  const linked = new Set(manual.flatMap((row) => row.links.map(({ href }) => href)));
  const incoming = generated.filter((row) => !row.links.some(({ href }) => linked.has(href)));
  return [...manual, ...incoming].sort(
    (a, b) => b.date.localeCompare(a.date) || (a.at && b.at ? b.at.localeCompare(a.at) : 0),
  );
}

export function latestByProject<T extends Note>(newestFirst: T[]) {
  const seen = new Set<string>();
  return newestFirst.filter((row) => {
    if (row.project === 'dhgt' || row.kind === 'brief' || seen.has(row.project)) return false;
    seen.add(row.project);
    return true;
  });
}
