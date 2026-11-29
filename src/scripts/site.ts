import { initDetails } from './details';
import { initImageFeedback } from './image-feedback';
import { initLanguageControls } from './language-controls';
import { initNavigation } from './navigation';
import { onPageLoad } from './page-lifecycle';
import { initSpatial } from './spatial';
import { initTheme } from './theme';
import './article-navigation';

onPageLoad((signal) => {
  initSpatial(signal);
  initNavigation(signal);
  initLanguageControls(signal);
  initTheme(signal);
  initDetails(signal);
  initImageFeedback(signal);
});
