import { z } from 'astro/zod';
const localized = z.object({ zh: z.string().min(1), en: z.string().min(1) });
const link = z
  .string()
  .refine(
    (value) =>
      value === '' ||
      /^https?:\/\//.test(value) ||
      /^(\/?[A-Za-z0-9._-]+[\w./#?=&%-]*|\/|\.\/)$/u.test(value),
    'Use a local path or an HTTP(S) URL',
  );
export const projectIds = [
  'flash',
  'opennook',
  'republica',
  'simulator',
  'website',
  'dhgt',
] as const;
export const projectsSchema = z
  .array(
    z.object({
      id: z.enum(projectIds),
      name: z.string().min(1),
      subtitle: localized,
      category: localized,
      description: localized,
      status: localized,
      tags: z.array(z.string()),
      href: link,
      github: link,
      action: link,
      image: z.string().startsWith('/assets/'),
      imageAlt: localized,
      accent: z.enum(['lavender', 'sage', 'rose']),
      source: z.string(),
      sourceDate: z.string(),
      features: z.array(z.object({ title: localized, body: localized })),
    }),
  )
  .refine(
    (items) =>
      new Set(items.map((p) => p.id)).size === projectIds.length &&
      items.length === projectIds.length,
    'Keep one entry for every project',
  );
export const updatesSchema = z
  .array(
    z
      .object({
        id: z.string().regex(/^[A-Za-z0-9_-]+$/),
        date: z.iso.date(),
        project: z.enum(projectIds),
        kind: z.enum(['manual', 'progress', 'release', 'preview', 'brief']).default('manual'),
        title: localized,
        body: localized.optional(),
        sourceDate: z.string().nullable().optional(),
        links: z.array(z.object({ label: localized, href: link })).min(1),
      })
      .refine(
        (row) => (row.kind === 'brief' ? !row.body : !!row.body),
        'Only briefs omit the summary',
      )
      .refine(
        (row) =>
          row.kind === 'manual' ||
          row.links.every(({ href }) =>
            /^https:\/\/github\.com\/jiangfengyuan\/(?:jiangfengyuan\.github\.io|Cloud-Republica|Project-FLASH|OpenNook|Simulator)\/(?:commit\/(?:[0-9a-f]{40}|[0-9a-f]{64})|pull\/[1-9]\d*|releases\/tag\/[^\s?#]+)$/.test(
              href,
            ),
          ),
        'Automated notes must cite an allowed GitHub source',
      ),
  )
  .refine(
    (items) => new Set(items.map((u) => u.id)).size === items.length,
    'Update anchors must be unique',
  );
export const profileSchema = z.object({
  name: z.string().min(1),
  role: localized,
  intro: localized,
  description: localized,
  bio: z.array(localized),
  email: z.email(),
  github: z.url(),
  bilibili: z.url(),
  skills: z.array(z.string()),
});
