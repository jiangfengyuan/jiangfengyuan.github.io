import { language, localized } from './i18n';
import { panel } from './motion';

export function initImageFeedback(signal: AbortSignal) {
  // 作品图沿用画框尺寸，提示独立于旋转的设备与裁切区域。
  document.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
    const fail = () => {
      if (img.dataset.failed) return;
      img.dataset.failed = 'true';
      const note = document.createElement('p');
      note.className = 'image-error';
      note.textContent =
        localized('图片暂时无法加载', 'Image unavailable') +
        (img.alt ? (language() === 'zh' ? '：' : ': ') + img.alt : '');
      const frame = img.closest('.cover-art, .folio-image, .product-visual, .game-screen');
      img.hidden = true;
      if (frame) frame.append(note);
      else (img.closest('picture') ?? img).insertAdjacentElement('afterend', note);
      panel(note, true);
    };
    img.addEventListener('error', fail, { signal });
    if (img.complete && img.naturalWidth === 0) fail();
  });
}
