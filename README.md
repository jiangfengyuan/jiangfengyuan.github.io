# Hayden — Projects, writing & everyday life

Hayden 的作品、产品介绍与写作空间。Astro 7 + TypeScript + 原生 CSS，生成静态 HTML，通过 GitHub Actions 发布到 GitHub Pages。

## 开发与验证

需要 Node.js 24 LTS 和 npm，依赖版本由 package-lock.json 锁定。

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
npm run test:e2e
```

本地端到端测试使用已安装的 Chrome。本机 macOS 运行 Playwright Firefox 时，自带 Firefox 可能因系统应用数据目录保护无法启动（`Could not find profile folder.`），需通过 `PLAYWRIGHT_FIREFOX_EXECUTABLE` 指定独立 Firefox 二进制，或在 Linux CI 中运行；Chromium 与 WebKit 测试不受影响。Linux CI 可先运行 `npx playwright install --with-deps chromium`，再以 `CI=1 npm run test:e2e` 验证。`ASTRO_TELEMETRY_DISABLED=1` 可关闭构建工具遥测。

## 页面和内容

- `/` 以 Flash 一闪的 Android 实际界面作封面，依次展示更多作品、项目动态、近期写作和个人介绍。`/about/` 为个人资料与联系。
- [作品目录](https://jiangfengyuan.github.io/projects/) 分为[应用](https://jiangfengyuan.github.io/projects/#apps)、[游戏](https://jiangfengyuan.github.io/projects/#games)和[网站与社团](https://jiangfengyuan.github.io/projects/#web)。每个公开项目都能直达对应的 GitHub 仓库和动态。项目介绍也提供最近一条完整动态及返回原作品的入口。
- `/projects/opennook/`、`/projects/mimienterprise/` 和 `/projects/website/` 从 `src/data/projects.json` 生成。MimiEnterprise 对应 Simulator 仓库。目录分组和导航共用 `src/data/content.ts` 中的 `workGroups`，自动同步只更新项目动态。
- 本仓库在 GitHub Actions 上构建时，站点地图使用与页面规范链接一致的 `jiangfengyuan.github.io`。独立构建保留 `hayden-max.cn` 配置。
- `/flash/`、`/republica/` 为独立产品页。原 `/dhgt/`、`/dhgt.html` 及七种外语版本跳转至 [DHGT 独立官网](https://dhgtmotorsport.cn/) 的对应语言首页。启用脚本时保留查询参数和章节锚点，禁用脚本时仍可通过自动刷新或页内链接进入对应语言首页。
- `/blog/` 写作列表；`/blog/<ID>/` 预渲染文章；`/updates/` 项目动态。
- `/blog-admin/` 文章导入工具：仅在本地 `npm run dev` 时可用；线上构建只输出说明页（noindex，不进入导航或 sitemap）。
- 英文站位于 `/en/` 下，路由与中文一一对应（如 `/en/about/`、`/en/blog/<ID>/`），并有独立的 `/en/rss.xml` 与 `/en/search-index.json`。
- `src/content/posts/*.md` 文章；`src/data/` 中的项目、动态和个人资料为 CMS 内容源。
- 站点外壳加载公共设计变量、导航和交互样式；产品页、品牌页、文章阅读和筛选界面各自引入所需规则。中英文 RSS 与搜索索引统一由 `src/data/writing-endpoints.ts` 生成。

中文为默认语言（`/`），英文为独立静态页面（`/en/`）；语言由 URL 决定，语言切换按钮跳转到对应语言的同一页面，并保留 query 与 hash，禁用 JavaScript 时同样可用。页面输出 `hreflang` 与 canonical，sitemap 含语言互链。`site-theme` 保存主题偏好，首次跟随系统。主要内容与导航在禁用 JavaScript 时也能访问。页面间导航使用 View Transitions 淡入淡出，滚动进场动画仅在启用 JavaScript 且未开启减弱动态效果时生效。从写作列表打开文章时，文章层带骨架从右侧推入，随后标题由低处逐字浮现并上移、封面图自下而上展开、正文淡入（`src/scripts/article-open.ts`）；开启减弱动态效果时直接显示完整文章。首页、作品页的大图经构建管线生成 AVIF/WebP 多尺寸。部分交互（如主题切换、复制邮箱成功）在支持 `navigator.vibrate` 的设备上提供短振动反馈，属于渐进增强；iOS 与鸿蒙等环境待真机验证，视觉与文本反馈始终保留。非中文浏览器首次访问时显示 English hint，可一键前往英文首页或关闭，不影响默认中文内容。

首页进入 Flash 时展开纸页。通过浏览器后退、站点字标、首页菜单或详情页的返回链接回到首页时，纸页重新合拢。从作品目录进入详情再返回，会定位到对应卡片。开启减少动态效果后直接切换。禁用 JavaScript 时，详情页的返回链接始终指向目录中对应的作品。

## GitHub 项目动态

首页按日期列出五个项目各自最新的一条完整动态。[中文归档](https://jiangfengyuan.github.io/updates/) 和[英文归档](https://jiangfengyuan.github.io/en/updates/) 保留全部精选、简讯和手写记录。可以用 `?project=flash` 筛选，或用 `#flash-paper-alpha1` 直达原文。日期以北京时间为准，同日更新再按具体时间排序。

| 项目 | 公开仓库 | 筛选值 |
| --- | --- | --- |
| Hayden 官网 | [jiangfengyuan.github.io](https://github.com/jiangfengyuan/jiangfengyuan.github.io) | `website` |
| Flash 一闪 | [Project-FLASH](https://github.com/jiangfengyuan/Project-FLASH) | `flash` |
| Cloud Republic | [Cloud-Republica](https://github.com/jiangfengyuan/Cloud-Republica) | `republica` |
| OpenNook | [OpenNook](https://github.com/jiangfengyuan/OpenNook) | `opennook` |
| MimiEnterprise | [Simulator](https://github.com/jiangfengyuan/Simulator) | `simulator` |

### 怎样选取内容

- `scripts/updates/sources.mjs` 固定账户、仓库和首次核对的历史边界。首轮追溯 545 条公开提交，包含官网旧历史。`milestones.mjs` 将已核对的提交映射到双语条目。
- `github.mjs` 检查默认分支和公开版本，固定提交后分页读取。普通同步比较上一次保存的提交与当前提交，版本新增、变更或撤回时重读该仓库的历史。
- `rules.mjs` 使用中英文规则和双语模板，`curate.mjs` 合并同一次变更的提交、合并请求和版本记录。能确认功能和结果时提供摘要，只能确认主题时保留简讯和来源。跳过维护、无明确依据的内容和机器人同步提交。测试版单独标记。页面不转贴原始提交信息，也不调用语言模型。
- `src/data/updates.json` 由 Pages CMS 维护，原有锚点继续有效。手写条目与自动条目引用同一来源时优先显示手写条目。DHGT 保留在归档中。自动结果写入 `src/data/github-updates.json`，由 Astro 生成静态页面，访客浏览时无需请求 GitHub。

### 运行与恢复

```sh
npm run updates:sync -- --dry-run
npm run updates:sync
npm run updates:sync -- --full
```

第一个命令只检查变化。第二个执行增量同步。调整历史条目或模板后，用第三个从头重算，再运行 `npm test` 和 `npm run build`。本地可使用环境变量 `GITHUB_TOKEN` 读取公开仓库，令牌不写入文件。

[网站工作流](https://github.com/jiangfengyuan/jiangfengyuan.github.io/actions/workflows/pages.yml) 每 6 小时检查一次，计划时间为北京时间 02:17、08:17、14:17、20:17。也可以在 Actions 选择 **Run workflow**，在 `main` 手动检查，勾选 **Rebuild all five histories from GitHub** 可重算全部历史。直接推送和 PR 使用仓库内已有快照。

没有内容变化时，工作流跳过构建和部署。单个项目读取失败会保留该项目上一次成功的内容，并在 Actions 中给出警告。全部不可用、首次缺失快照或全量重算不完整时停止写入。新内容通过测试、依赖审计、构建和浏览器检查后才发布到 Pages。发布成功后，仅保存快照的任务获得本站仓库写权限。如果主分支已前进，普通推送会拒绝覆盖，下一次同步会从新版本重新计算。

## Pages CMS

1. 登录 [Pages CMS](https://app.pagescms.org/)，用 GitHub 授权 `jiangfengyuan/jiangfengyuan.github.io` 仓库。
2. 选择 `main`，管理界面会读取仓库根目录 `.pages.yml`。
3. 编辑文章、项目动态、项目介绍或个人资料，图片上传至 `public/assets/uploads/`。
4. 草稿勾选时，文章不生成公开地址，也不进入列表、搜索、RSS 或 sitemap。公开仓库中的源文件仍然公开。
5. 取消草稿并保存，CMS 提交触发 GitHub Actions。只有构建成功后才部署；失败时线上保留上一版，在 Actions 查看诊断。

文章 ID 发布后保持不变；仅使用字母、数字、`-` 与 `_`。字段包含标题、日期（YYYY-MM-DD）、标签、摘要、原文语言、草稿、可选封面和封面替代文字。

英文译文是单独的文章文件：ID 为中文 ID 加 `-en`（如 `20260827-uzA9yg-en`），`language` 设为 `en`，`translationOf` 填中文原 ID。英文文章发布在 `/en/blog/<中文 ID>/`，与中文版互为语言切换目标。首次 GitHub 登录授权需要仓库所有者完成；无需把密钥放进官网。

## 公众号导入与 Markdown 写作

本地运行 `npm run dev` 后打开 `/blog-admin/`，粘贴公众号正文或 HTML 源码，或者切换到 Markdown。工具移除脚本、隐藏节点、事件属性与危险链接，保留表格、题注、列表和代码。

- 预览后导出完整 Markdown 文件，上传到 `src/content/posts/`。
- 或复制正文，粘贴到 Pages CMS 的 **Source** 模式，填写标题、日期、标签等元数据。
- 导入默认为草稿。外部公众号图片保留原引用，不自动下载；失效时阅读页显示提示。新文章建议使用 CMS 图片上传。

## 兼容与部署

`/*.html` 是迁移用的 noindex 双语跳转桩，保留旧扁平链接的查询参数与锚点，不是旧页面内容；`/blog?p=ID` 和 `/blog.html?p=ID` 跳转到对应文章。无脚本访问旧文章链接时仍可从文章目录选择 ID。

已迁到 DHGT 官网的 11 篇双语文章由 `src/i18n.ts` 中的 `dhgtStories` 清单确定。导航、搜索、RSS 和文章前后篇指向独立站，本站文章 URL、语言切换与 RSS GUID 继续保留。新增个人文章默认在本站打开。扁平页 `public/blog.html` 保留历史 ID 入口，列表同时用于无脚本访问和查询参数跳转。

GitHub 仓库 **Settings → Pages → Build and deployment → Source** 使用 **GitHub Actions**。推送 `main` 后运行 `.github/workflows/pages.yml`，执行依赖安装、内容测试、类型检查和静态构建，再发布 `dist/`。PR 仅构建，不部署。

### 独立域名同步

每次发布前，工作流会测试同步程序，并把已通过浏览器检查的公开静态文件打包。阿里云个人站通过 HTTPS 读取[版本清单](https://jiangfengyuan.github.io/hayden-release/latest.json)，按需下载对应的 ZIP。清单随 Pages 上线，包含构建批次、提交号、文件数和 SHA-256。没有变化的定时检查不会生成新包。

- 在目标 Ubuntu 服务器首次接入时，先核对旧站根目录、首页指纹和 `webdeploy` 归属，再从同一提交的 `deploy/` 目录运行 `python3 -I hayden_sync.py check` 和 `sudo bash install-hayden.sh`。首次切换保留原站备份，安装程序不会改写 DNS、Nginx 或证书。
- 安装后 `hayden-site-sync.timer` 每 5 分钟检查已发布版本。验收覆盖根域名与 www 的中英文目录、首页、动态和旧社团跳转。查看运行结果可执行 `sudo journalctl -u hayden-site-sync.service -n 20 --no-pager`。紧急更新可执行 `sudo systemctl start hayden-site-sync.service`。
- 暂停更新用 `sudo systemctl disable --now hayden-site-sync.timer`。若有上一版可回退，待当前同步结束后执行 `sudo -u webdeploy python3 -I /usr/local/lib/hayden-site-sync/hayden_sync.py rollback`。若要恢复第一次接入前的整站目录，确认备份后执行 `sudo /usr/local/lib/hayden-site-sync/install-hayden.sh restore`。
- 日常同步只更新静态内容。服务器程序由管理员单独维护。仓库中修改安装程序不会在服务器上自动执行。

回滚基线：`2ca3906`（原生 HTML/CSS/JS 旧站）。重构后的回滚使用先前成功构建的 Astro 提交；需要回到旧站时，恢复该提交并将 Pages Source 改回 branch/main。

## 内容与图片依据

- Flash：Project-FLASH `b2249d7`（2026-10-04）。三端 Alpha、真机互传、签名和新版发布边界按公开文档表达。Android 截图来自本地开发验证，说明见 `public/assets/flash/README.md`。
- Cloud Republic：Cloud-Republica `685cb27`（2026-09-19），保留原始截图及 MIT 来源说明。
- DHGT 与七篇文章：旧站 `2ca3906` 内容迁移；原文、文章 ID、日期、标签、图片与题注保留。

迁移后，可用 `node scripts/migrate-articles.mjs /path/to/old/posts` 比较原文与生成 HTML 的文本、表格、图片引用和题注。
