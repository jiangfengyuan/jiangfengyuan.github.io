import { getCollection } from 'astro:content';
import rawProjects from './projects.json';
import rawUpdates from './updates.json';
import github from './github-updates.json';
import { latestByProject, mergeNotes } from './project-notes';
import rawProfile from './profile.json';
import { projectsSchema, updatesSchema, profileSchema } from './schemas';
import { postSlug, siteLocales, type Locale } from '../i18n';
export type Localized = { zh: string; en: string };
export const projects = projectsSchema.parse(rawProjects);
export type Project = (typeof projects)[number];
export function projectById(id: Project['id']) {
  return projects.find((project) => project.id === id)!;
}
// 分组同时用于目录和全站菜单。产品旧地址及 DHGT 独立入口保持不变。
export const workGroups = [
  {
    id: 'apps',
    title: { zh: '应用', en: 'Apps' },
    items: [projectById('flash'), projectById('opennook')],
  },
  {
    id: 'games',
    title: { zh: '游戏', en: 'Games' },
    items: [projectById('republica'), projectById('simulator')],
  },
  {
    id: 'web',
    title: { zh: '网站与社团', en: 'Web & community' },
    items: [projectById('website'), projectById('dhgt')],
  },
];
// Astro 会给静态路径数组附加路由缓存。两个语种各生成独立的数组。
export const projectPaths = () =>
  projects
    .filter((project) => project.href.startsWith('/projects/'))
    .map((project) => ({ params: { slug: project.href.split('/')[2] }, props: { project } }));
export const updates = updatesSchema.parse(
  mergeNotes(
    rawUpdates,
    Object.values(github).flatMap(({ notes }) => notes),
  ),
);
export const homeUpdates = latestByProject(updates);
export const profile = profileSchema.parse(rawProfile);
export async function publishedPosts(locale: Locale = 'zh') {
  // Articles exist in the site locales only; DHGT-only locales list the English versions.
  const language = siteLocales.includes(locale) ? locale : 'en';
  return (
    await getCollection('posts', ({ data }) => !data.draft && data.language === language)
  ).sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.id.localeCompare(a.data.id));
}
export { postSlug };
export { site } from './site.mjs';
