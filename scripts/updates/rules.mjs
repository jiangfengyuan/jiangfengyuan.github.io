import { brief, headline, localized } from './sources.mjs';

// 只匹配明确的动作和对象，页面绝不直接转载外部提交标题、说明或作者信息。
const features = [
  [
    /full[- ]text search|全文搜[索尋]/i,
    '全文搜索',
    'Full-text search',
    '输入正文中的词句，就能查找相关内容。',
    'Find entries using words and phrases from their text.',
  ],
  [
    /dark (?:mode|theme)|深色模式|暗色主题/i,
    '深色模式',
    'Dark mode',
    '界面新增深色外观，方便在暗处阅读。',
    'A darker appearance makes the interface easier to read in low light.',
  ],
  [
    /keyboard (?:shortcuts|navigation)|键盘(?:快捷键|导航)/i,
    '键盘操作',
    'Keyboard controls',
    '可以直接用键盘操作界面，减少在键盘和鼠标之间切换。',
    'New keyboard controls let you work with fewer trips to the mouse.',
  ],
  [
    /offline (?:mode|support|access)|离线(?:模式|访问|使用)/i,
    '离线访问',
    'Offline access',
    '没有网络连接时也能使用离线功能。',
    'Offline access keeps supported features available without a network connection.',
  ],
  [
    /auto[- ]?save|自动保存/i,
    '自动保存',
    'Autosave',
    '修改会自动保存，减少手动保存的次数。',
    'Changes are saved automatically as you work.',
  ],
  [
    /markdown export|export (?:\w+ )?(?:to|as) markdown|(?:导出为?|导出 )markdown|markdown 导出/i,
    '导出 Markdown',
    'Markdown export',
    '可以导出 Markdown 文件，在其他编辑器中继续写作。',
    'Export a Markdown file to continue writing in another editor.',
  ],
  [
    /pdf export|export (?:\w+ )?(?:to|as) pdf|导出为? ?pdf|pdf 导出/i,
    '导出 PDF',
    'PDF export',
    '可以把内容保存为 PDF 文件，方便打印或分享。',
    'Save a PDF copy for printing or sharing.',
  ],
  [
    /calendar view|日历视图/i,
    '日历视图',
    'Calendar view',
    '在日历上按日期浏览记录。',
    'Browse entries by date on a calendar.',
  ],
  [
    /search filters?|搜索筛选/i,
    '搜索筛选',
    'Search filters',
    '可以用筛选条件缩小搜索结果的范围。',
    'Narrow a list of search results by applying filters.',
  ],
  [
    /screen reader support|voiceover support|屏幕阅读器支持|旁白支持/i,
    '屏幕阅读器支持',
    'Screen reader support',
    '可以借助屏幕阅读器了解界面中的内容。',
    'Screen readers can now read the interface aloud.',
  ],
  [
    /reduced[- ]motion (?:support|mode)|减少动态效果/i,
    '减少动态效果',
    'Reduced motion',
    '界面可以减少动画，让内容切换更平稳。',
    'A reduced motion option limits animations during navigation.',
  ],
  [
    /quick capture|快速记录/i,
    '快速记录',
    'Quick capture',
    '新增快速记录入口，方便随手记下想法。',
    'A new shortcut lets you jot down an idea as it comes to you.',
  ],
];

const topics = [
  [/accessibility|voiceover|a11y|无障碍|辅助功能/i, '辅助功能', 'Accessibility'],
  [/backup|restore|migration|备份|恢复数据|迁移资料库/i, '备份与恢复', 'Backup and restore'],
  [/library|资料库/i, '资料库', 'Library'],
  [/search|搜索|检索/i, '搜索', 'Search'],
  [/\bi18n\b|translation|locali[sz]ation|翻译|语言切换|本地化/i, '语言与翻译', 'Localization'],
  [/reminder|notification|提醒|通知/i, '提醒与通知', 'Reminders and notifications'],
  [/navigation|sidebar|menus?|导航|侧栏|菜单/i, '导航', 'Navigation'],
  [/calendar|日历/i, '日历', 'Calendar'],
  [/onboarding|tutorial|新手|导览/i, '使用引导', 'Getting started'],
  [/\b(?:import|export|sharing|share)\b|导入|导出|分享/i, '导入与分享', 'Import and sharing'],
  [/\b(?:save|saving|storage|autosave)\b|存档|保存/i, '存储', 'Storage'],
  [
    /\b(?:deck|cards?|hand|purification|habitat|gameplay)\b|牌组|手牌|净化|栖息地/i,
    '玩法',
    'Gameplay',
  ],
  [/notch|workspace|刘海|工作区/i, '工作区', 'Workspace'],
  [/经营|行业|finance|economy|simulation/i, '经营系统', 'Business simulation'],
  [/\b(?:graphics|rendering|lighting)\b|光照|画质|三维街景/i, '场景与画面', 'Graphics'],
  [/keyboard|hotkey|shortcut|键盘|快捷键/i, '键盘操作', 'Keyboard controls'],
  [/article|reading|blog|文章|阅读/i, '阅读', 'Reading'],
  [/animation|motion|transition|动画|转场|动效/i, '界面动效', 'Motion'],
  [
    /\b(?:ui|ux|design|layout|theme|typography|interface|appearance)\b|界面|版式|主题|布局|排版/i,
    '界面设计',
    'Interface design',
  ],
  [/\bperf(?:ormance)?\b|性能|加载速度/i, '性能', 'Performance'],
];

const maintenance =
  /^(?:build|chore|test|ci|docs?|style|refactor|revert|merge|bump|deps|release)(?:\b|\()|^(?:更新依赖|修复构建|调整测试|新增测试|补充测试|自动同步|回滚)|^(?:feat|fix|perf)\((?:ci|build|deps|test|docs|lint|tooling|workflow)\)|\b(?:dependabot|renovate|unit tests?|e2e tests?|ci checks?|regression tests?)\b|(?:via Pages CMS|仅测试|回归测试|审计报告)/i;
const uncertain =
  /\b(?:wip|draft|prototype|scaffold|experiment(?:al)?|plan(?:ned)?|prepare|preparation|proposal|mock|placeholder|pending|blockers?|not yet|unsupported|disabled?|remove[ds]?|without|revert(?:ed)?|do not)\b|(?:草案|准备|计划|待完成|实验性|占位|移除|禁用|未支持|不支持|尚未|暂不|取消)/i;
const addition =
  /^(?:(?:feat|feature)(?:\([^)]*\))?!?:\s*)?(?:(?:add(?:s|ed)?|introduce[sd]?|enable[sd]?|implement(?:s|ed)?|support(?:s|ed)?)\s+|(?:新增|加入|增加|引入|实现|支持|接入|添加)\s*)/i;
const peripheral =
  /\b(?:tests?|checks?|fixtures?|docs?|documentation|diagnostics?|telemetry|example|sample|dependencies|benchmarks?|snapshots?|lint)\b|测试用例|文档|回归检查|测试脚本|构建流程/i;
const scopedFeatures = [
  [
    'republica',
    /^(?:undo (?:a |the )?(?:move|play)|撤销出牌)$/i,
    '撤销出牌',
    'Undo a play',
    '可以撤销刚才的出牌操作，重新选择。',
    'Take back a play and choose another card.',
  ],
  [
    'flash',
    /^(?:weekly (?:review|recap)|周回顾)$/i,
    '周回顾',
    'Weekly review',
    '在一处回看一周的记录。',
    'Revisit the week’s entries in one place.',
  ],
  [
    'flash',
    /^(?:local (?:data )?backup|本地备份)$/i,
    '本地备份',
    'Local backups',
    '可以在本机保存一份记录备份。',
    'You can keep a local backup of your entries.',
  ],
  [
    'republica',
    /^(?:game replay|match replay|对局回放)$/i,
    '对局回放',
    'Game replays',
    '可以回看一局游戏的过程。',
    'Replay a game to see how it unfolded.',
  ],
  [
    'republica',
    /^(?:save and resume|存档与读档)$/i,
    '保存对局',
    'Save and resume',
    '可以保存当前牌局，稍后接着玩。',
    'Save a game and pick up where you left off.',
  ],
  [
    'opennook',
    /^(?:clipboard history|剪贴板历史)$/i,
    '剪贴板历史',
    'Clipboard history',
    '可以找回之前复制过的内容。',
    'Find items you copied earlier.',
  ],
  [
    'simulator',
    /^(?:scenario editor|剧本编辑器)$/i,
    '剧本编辑器',
    'Scenario editor',
    '可以自己编辑经营剧本。',
    'Create your own business scenarios.',
  ],
];

export function classify(project, text) {
  const title = text
    .split('\n', 1)[0]
    .trim()
    .replace(/\s+\(#\d+\)$/, '');
  if (
    title.length > 300 ||
    maintenance.test(title) ||
    peripheral.test(title) ||
    uncertain.test(title)
  )
    return;
  if (
    project === 'website' &&
    /^feat: add GitHub project catalog and restore paper return transitions$/i.test(title)
  ) {
    return headline(
      '作品目录新增三个项目',
      'Three additions to the project index',
      'OpenNook、MimiEnterprise 和本站都有了中英文介绍。从 Flash 返回首页时，封面会重新合拢。',
      'OpenNook, MimiEnterprise and this site now have pages in both languages. Return home from Flash to see the cover fold back into place.',
    );
  }
  if (
    project === 'website' &&
    /^feat: add bilingual GitHub project updates and history$/i.test(title)
  ) {
    return headline(
      '五个项目的进展，汇在一处',
      'One place to follow five projects',
      '首页列出各项目的最新精选。打开「全部动态」，可以按项目回看早期里程碑。',
      'Find the latest highlight from each project on the homepage, or filter all updates to trace its history.',
    );
  }
  if (
    project === 'website' &&
    /^feat: refine Hayden's bilingual pages and add paper transitions$/i.test(title)
  ) {
    return headline(
      '像翻过一页纸一样进入作品',
      'A page turn between projects',
      '首页与作品页之间新增纸页衔接，开启减少动态效果时会直接切换。',
      'A paper transition connects the homepage and project pages. Reduced motion skips the effect.',
    );
  }
  if (
    !/^(?:feat|fix|perf|feature|improve|polish|redesign|resolve|optimize|refine|update|build|repair)\b|^(?:改进|重做|修复|调整|完善|优化|细化|改为|更新)/i.test(
      title,
    ) &&
    !addition.test(title)
  )
    return;
  if (addition.test(title)) {
    // 只看动作后直接出现的对象。例如「为搜索增加测试」不表示新增搜索。
    const change = title
      .replace(addition, '')
      .replace(/^(?:support for |a |an |native |new )/i, '')
      .replace(/[。.!！]$/, '');
    for (const [key, pattern, ...copy] of scopedFeatures) {
      if (key === project && pattern.test(change)) return headline(...copy);
    }
    for (const [pattern, ...copy] of features) {
      if (change.match(pattern)?.[0] === change) {
        return headline(...copy);
      }
    }
  }
  if (/^(?:fix(?:\([^)]*\))?:\s*|修复)/i.test(title)) {
    if (
      /\bcrash (?:when |on )?(?:opening the app|launch(?:ing)?|startup)[.!]?$/i.test(title) ||
      /(?:启动时|打开应用时)(?:闪退|崩溃)/.test(title)
    ) {
      return headline(
        '修复启动时的闪退',
        'Fixed a crash at launch',
        '修复了打开应用时可能意外退出的问题。',
        'Opening the app no longer causes the reported crash.',
      );
    }
    if (
      /(?:lost|missing|reset) (?:reading |scroll )?position (?:on|when) (?:language switch|switching languages)|切换语言时(?:阅读|滚动)位置丢失/i.test(
        title,
      )
    ) {
      return headline(
        '切换语言后保留阅读位置',
        'Stay in place when switching languages',
        '切换语言后，页面会回到刚才读到的位置。',
        'Switching languages keeps your place in the text.',
      );
    }
  }
  const topic = topics.find(([pattern]) => pattern.test(title));
  if (topic) return brief(topic[1], topic[2]);
}

// 版本名有时比 prerelease 字段更准确。仅抄录版本号，不把任意标签和发布说明带进页面。
export function releaseCopy(project, release) {
  const { tag_name: tag, name = '', prerelease, draft, published_at } = release;
  if (
    draft ||
    !published_at ||
    !tag ||
    /^\.{1,2}$/.test(tag) ||
    (project === 'website' && tag === 'test')
  )
    return;
  const description = [tag, name].join(' ');
  if (
    /\b(?:draft|blocked|withdrawn|preparation|not released|unpublished|cancelled)\b|草稿|已撤回|准备发布/i.test(
      description,
    )
  )
    return;
  const version = tag.match(
    /(?:^|[-_/ ])v?(\d{1,4}(?:\.\d{1,5}){1,3})(?=$|[\s._+-]|alpha|beta|rc)/i,
  )?.[1];
  const preview =
    prerelease ||
    /alpha|beta|preview|nightly|dev[-.]|snapshot|(?:^|[\d\s._-])(?:rc|test|canary|pre)(?:[\s._\d-]|$)|candidate|测试|预览|候选|内测|公测/i.test(
      description,
    );
  if (project === 'flash' && tag === 'Android-v0.1.0-Alpha') {
    return {
      ...headline(
        '首个 Android Alpha 测试包',
        'The first Android alpha',
        '一闪提供了 0.1.0 Alpha 的 Android 安装包，供早期测试。',
        'The first Android APK for Flash 0.1.0 is available for alpha testing.',
      ),
      kind: 'preview',
    };
  }
  if (!version)
    return brief(preview ? '测试版记录' : '版本记录', preview ? 'Preview build' : 'Version update');
  const number = version ? ' ' + version : '';
  const channel = /android/i.test(description)
    ? 'Android '
    : /macos/i.test(description)
      ? 'macOS '
      : /\bios\b/i.test(description)
        ? 'iOS '
        : '';
  const stage = /alpha/i.test(description)
    ? 'Alpha'
    : /beta/i.test(description)
      ? 'Beta'
      : /(?:\brc\d*|candidate|候选)/i.test(description)
        ? 'RC'
        : '';
  const suffix = stage ? ' ' + stage : '';
  return {
    kind: preview ? 'preview' : 'release',
    title: localized(
      (channel + number.trim() + suffix + (preview ? ' 测试版' : ' 正式版')).trim(),
      (channel + 'Version' + number + suffix + (preview && !stage ? ' preview' : '')).trim(),
    ),
    body: preview
      ? localized(
          '这个版本用于提前体验，测试说明见 GitHub。',
          'This build is for early testing. The GitHub release has the details.',
        )
      : localized(
          '项目已在 GitHub 发布这个版本，具体变更见版本说明。',
          'The release notes on GitHub describe what changed in this version.',
        ),
  };
}
