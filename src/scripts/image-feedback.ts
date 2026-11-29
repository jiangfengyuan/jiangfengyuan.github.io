import { language, localized } from './i18n';
import { panel } from './motion';

export function initImageFeedback(signal: AbortSignal) {
  // Give failed remote article images an explicit, readable fallback.
  document.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
    const fail = () => {
      if (img.dataset.failed) return;
      img.dataset.failed = 'true';
      const note = document.createElement('p');
      note.className = 'image-error';
      note.textContent =
        localized('图片暂时无法加载', 'Image unavailable') +
        (img.alt ? (language() === 'zh' ? '：' : ': ') + img.alt : '');
      img.insertAdjacentElement('afterend', note);
      img.hidden = true;
      panel(note, true);
    };
    img.addEventListener('error', fail, { signal });
    img.addEventListener(
      'load',
      () => {
        if (img.loading === 'lazy' && img.closest('.project-media')) panel(img, true);
      },
      { signal },
    );
    if (img.complete && img.naturalWidth === 0) fail();
  });
}
