import { hrefFor, localeFromPath } from '../i18n';

export function redirectLegacyPost() {
  // ClientRouter 在页面切换后保留监听器，只有博客列表上的 p 参数才是文章编号。
  if (!/^\/(?:en\/)?blog\/?$/.test(location.pathname)) return;
  const params = new URLSearchParams(location.search);
  const id = params.get('p');
  if (!id) return;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return location.replace('/404.html');
  params.delete('p');
  const target = hrefFor(`/blog/${id}/`, localeFromPath(location.pathname));
  location.replace(target + (params.size ? '?' + params : '') + location.hash);
}
