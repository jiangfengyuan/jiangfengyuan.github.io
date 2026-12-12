import rss from '@astrojs/rss';
import { profile, publishedPosts, site } from './content';
import { hrefFor, localeMeta, pathForLocale, postSlug } from '../i18n';

type WritingLocale = 'zh' | 'en';

export async function writingFeed(locale: WritingLocale) {
  return rss({
    title: 'Hayden — Writing & notes',
    description: locale === 'en' ? profile.description.en : '作品、赛车与日常的持续记录。',
    site,
    items: (await publishedPosts(locale)).map((post) => ({
      title: post.data.title,
      description: post.data.summary,
      pubDate: new Date(post.data.publishedAt || post.data.date),
      link: hrefFor('/blog/' + postSlug(post) + '/', locale),
      // 已订阅的读者仍使用原文永久地址作为标识，避免新链接触发重复推送。
      customData: `<guid isPermaLink="true">${site}${pathForLocale('/blog/' + postSlug(post) + '/', locale)}</guid>`,
    })),
    customData: '<language>' + localeMeta[locale].hreflang + '</language>',
  });
}

export async function writingSearchIndex(locale: WritingLocale) {
  const entries = (await publishedPosts(locale)).map((post) => ({
    id: post.data.id,
    title: post.data.title,
    date: post.data.date,
    tags: post.data.tags,
    summary: post.data.summary,
    url: hrefFor('/blog/' + postSlug(post) + '/', locale),
  }));
  return new Response(JSON.stringify(entries), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
