import JSZip from 'jszip';
import { buildClientExtensionZipBytes } from './clientExtensionZip';
import { BUNDLED_ICON_BASE64, getBundledIconBytes } from './iconAssets';
import type { GuardPolicyConfig } from './types';

export interface CwsPermissionJustification {
  permission: string;
  scope: string;
  justification: string;
}

export interface CwsLaunchKit {
  version: string;
  author: {
    name: string;
    blogUrl: string;
    xUrl: string;
    xHandle: string;
  };
  listing: {
    zh: {
      name: string;
      summary: string;
      description: string;
    };
    en: {
      name: string;
      summary: string;
      description: string;
    };
    category: string;
    languages: string;
    homepageUrl: string;
    supportUrl: string;
  };
  singlePurpose: string;
  remoteCodeDeclaration: string;
  reviewerNotes: string;
  dataUsageChecklist: string[];
  permissions: CwsPermissionJustification[];
  privacyPolicyMarkdown: string;
  githubActionsYaml: string;
  firstTimeSteps: { step: string; title: string; detail: string }[];
}

export type CwsAssetLocale = 'en' | 'zh';

export const CWS_KIT_VERSION = '1.1.4';
export const CWS_SUBMISSION_KIT_ZIP_FILENAME = `troller-breaker-v${CWS_KIT_VERSION}-cws-submission-kit.zip`;
export const CWS_EXTENSION_ARCHIVE_NAME = `troller-breaker-chrome-ext-v${CWS_KIT_VERSION}.zip`;

export const CWS_LAUNCH_KIT: CwsLaunchKit = {
  version: CWS_KIT_VERSION,
  author: {
    name: '@评论尸',
    blogUrl: 'https://1q43.blog',
    xUrl: 'https://x.com/JeffreyCalm',
    xHandle: '@JeffreyCalm',
  },
  listing: {
    zh: {
      name: '喷子杀手 (Troller Breaker) - 微博 / X / 即刻 / Threads 评论助手',
      summary:
        '自动检测微博、X、即刻和 Threads 的不友善评论，支持删评、隐藏回复、折叠免打扰与对所有人隐藏，支持清理与标记双模式。',
      description: `不是为了“审查”，而是为了维护讨论，拒绝阴阳怪气。

「喷子杀手（Troller Breaker）」是一款面向内容创作者的评论区守护插件，帮助你自动识别并处理来自 微博、X（Twitter）、即刻 和 Threads 的不友善评论，把评论区还给认真交流的人。

核心特性：
1. 四平台原生适配，独立控制策略
- 微博（weibo.com）：自动删评或仅标记
- X（x.com）：调用原生隐藏回复（Hide reply）或仅标记
- 即刻（web.okjike.com）：自动折叠并设为不再通知，或仅标记
- Threads（threads.com）：调用原生对所有人隐藏（Hide for everyone）或仅标记
- 支持为每个平台单独开启/关闭，并自由切换「标记模式（仅标记不执行）」与「清理模式（自动处理）」

2. 专注识别低质情绪垃圾，保留理性反驳
- 基于 calibrated Decision 模型，针对五大维度精准打分：吹毛求疵/挑刺、恶意反问/阴阳怪气、挑衅/引战、辱骂/人身攻击、讽刺/嘲笑挖苦
- 支持自定义不友善概率阈值与最低敌意分；正常的不同观点、善意建议与建设性讨论会完整保留

3. 严格 BYOK 本地直连，零服务器中转
- 默认推荐 Google Gemini Decision（优先调用 Decision 2，限额满后自动降级至 Decision 1；目前 Google 免费层级为 Decision 2 和 Decision 1 每个 Key 每日提供 1 万次调用额度，单 Key 可满足每日 2 万条评论检查），同时支持 OpenAI Decisions API、Jev 以及自定义 Base URL / 中转站 / 本地代理
- 所有 API Key 与评论处理记录仅保存在你的本地浏览器中，不经过任何开发者服务器

4. 贴心的防误伤与管理体验
- 自动识别并跳过博主本人账号，支持跨平台白名单
- 自动汇总多次发布恶意评论的高频账号至「潜在喷子列表」
- 批量清理包含友善评论时自动弹窗二次确认，大批量清理自动分批间隔执行
- 支持简体中文、繁體中文、English、Tiếng Việt、日本語、한국어 六语界面，默认跟随浏览器语言

作者：@评论尸
个人博客：https://1q43.blog
X：https://x.com/JeffreyCalm`,
    },
    en: {
      name: 'Troller Breaker - Weibo, X, Jike & Threads Reply Guard',
      summary:
        'Filter hostile replies on Weibo, X, Jike & Threads (delete, hide for everyone, collapse). BYOK AI, Flag & Auto modes.',
      description: `Built to protect real discussions—not to censor different opinions.

Troller Breaker helps creators keep their comment sections constructive across Weibo, X (Twitter), Jike, and Threads by filtering sarcasm, passive-aggressive jabs, trolling, and personal attacks while preserving respectful disagreement.

Key Features:
1. Native Multi-Platform Moderation
- Weibo (weibo.com): Auto-delete unfriendly comments or flag for review
- X (x.com): Hide reply natively or flag for review
- Jike (web.okjike.com): Collapse & mute notifications or flag for review
- Threads (threads.com): Hide for everyone natively or flag for review
- Independent per-platform switches and Flag Only / Auto-Clean modes

2. Nuanced Detection That Keeps Healthy Debate
- Evaluates replies across 5 hostility dimensions: nitpicking, passive-aggressive rhetoric, provocation, insults/abuse, and sarcasm/mockery
- Adjustable probability threshold and minimum hostility score so constructive criticism stays intact

3. Strict BYOK Privacy — Zero Developer Servers
- Defaults to Google Gemini Decision (prioritizes Decision 2 and auto-falls back to Decision 1 on quota limit — Google’s free tier gives 10,000 calls/day per key for Decision 2 and 10,000/day for Decision 1, totaling 20,000 comment checks/day with one key), plus OpenAI Decisions API, TypeSafe Jev, and custom Base URL / local proxy support
- API keys, preferences, and moderation logs stay strictly in local browser storage and connect directly from your browser to your chosen AI provider

4. Built-in Safeguards
- Automatically detects and whitelists your own logged-in accounts, plus manual cross-platform whitelisting
- Tracks Repeat Offenders (>3 hostile comments) automatically
- Double-confirmation warning before bulk-cleaning friendly comments, with safe chunked execution (10 items per batch)
- Full 6-language UI (Simplified/Traditional Chinese, English, Vietnamese, Japanese, Korean)

Created by @评论尸
Blog: https://1q43.blog
X: https://x.com/JeffreyCalm`,
    },
    category: 'Social & Communication (社交与通讯)',
    languages: 'Chinese (Simplified), Chinese (Traditional), English, Vietnamese, Japanese, Korean',
    homepageUrl: 'https://tb.1q43.blog',
    supportUrl: 'https://x.com/JeffreyCalm',
  },
  singlePurpose:
    'Troller Breaker monitors incoming comments and replies received by the user on Weibo, X, Jike, and Threads, scores them for hostility using the user’s own AI Decision API key, and flags or moderates unfriendly replies (Weibo delete, X hide reply, Jike collapse & mute, Threads hide for everyone) according to user-configured thresholds.',
  remoteCodeDeclaration:
    'No, I am not using remote code. All JavaScript, HTML, and CSS are bundled statically inside the extension package. External network requests are strictly JSON data API calls to Weibo/X/Jike/Threads and the user-configured AI Decision API endpoint.',
  reviewerNotes: `How to test Troller Breaker v1.1.4 without a paid account or live social media moderation side effects:
1. Install the extension. The onboarding wizard opens automatically (options.html#onboarding).
2. In Step 2, select "Flag Only" mode for platforms so no real comments are deleted or hidden during review.
3. In Step 3 (or Settings), enter any free Google AI Studio Gemini API key (or OpenAI / Jev key), or click "Skip for now" to inspect the UI without an API key.
4. Open the "Single Test" tab inside the extension console (options.html#verify) to test AI hostility scoring on any sample comment text without needing to log into Weibo, X, Jike, or Threads.
5. No developer account or backend login is required—the extension operates locally in Chrome (strict BYOK).`,
  dataUsageChecklist: [
    '勾选「Website content（网站内容）」：仅在用户开启监测后读取收到的评论文本，并将其直接发送到用户自行配置的 AI 模型接口进行打分。',
    '勾选「Authentication information（身份验证信息）」：仅在本地读取当前浏览器的平台会话状态（不上传给开发者，仅用于向原平台发起删评/隐藏回复/折叠/对所有人隐藏请求）。',
    '不收集个人身份信息、健康信息、财务信息、位置信息、浏览历史或键盘记录。',
    '勾选三项 Limited Use 声明（不出售数据、不用于与核心功能无关的目的、不用于信用评估或借贷）。',
  ],
  permissions: [
    {
      permission: 'storage',
      scope: 'Core permission',
      justification:
        'Stores user settings (thresholds, per-platform modes, whitelist, language preference), the user’s local BYOK AI API keys, and the local comment moderation queue/logs inside chrome.storage.local. Data never leaves the browser except direct API calls to the user-selected AI provider.',
    },
    {
      permission: 'alarms',
      scope: 'Core permission',
      justification:
        'Schedules periodic background checks (every 1, 5, 10, or 15 minutes as chosen by the user) to fetch newly received comments when the Auto-Check master toggle is enabled.',
    },
    {
      permission: 'notifications',
      scope: 'Core permission',
      justification:
        'Optionally displays a desktop notification when an unfriendly comment is automatically moderated (deleted on Weibo, hidden on X, collapsed on Jike, or hidden for everyone on Threads), if the user enables notification alerts in Settings.',
    },
    {
      permission: 'cookies',
      scope: 'Core permission',
      justification:
        'Reads login/CSRF session cookies strictly on weibo.com, x.com/twitter.com, web.okjike.com, and threads.com/threads.net in order to detect whether the user is signed in, automatically whitelist the user’s own account, and authenticate official platform comment-fetch and moderation API calls on the user’s behalf. Cookies are never transmitted to any third-party or developer server.',
    },
    {
      permission: 'declarativeNetRequest',
      scope: 'Core permission',
      justification:
        'Scoped strictly via initiatorDomains to the extension’s own service worker ID (never intercepting regular user web tabs). Sets standard Referer/Origin headers on extension-initiated authenticated API requests to weibo.com, x.com, api.ruguoapp.com, and threads.com/threads.net so the platforms accept comment fetch and moderation actions.',
    },
    {
      permission: 'host_permissions',
      scope: 'Platform & built-in AI endpoints',
      justification:
        'Platform hosts (weibo.com, www.weibo.com, x.com, twitter.com, X official static bundle host abs.twimg.com for resolving dynamic GraphQL query IDs, web.okjike.com, api.ruguoapp.com, *.threads.com, *.threads.net, and Threads official static bundle host static.cdninstagram.com for resolving dynamic GraphQL moderation IDs) are required to fetch received replies and execute user-approved moderation actions. AI provider hosts (generativelanguage.googleapis.com, api.openai.com, api.typesafe.ai) allow direct BYOK classification requests without any developer proxy server.',
    },
    {
      permission: 'optional_host_permissions',
      scope: 'https://*/*, http://localhost/*, http://127.0.0.1/*',
      justification:
        'Requested strictly on-demand via chrome.permissions.request() ONLY when a user manually enters a custom AI relay or local proxy Base URL in Settings or Onboarding.',
    },
  ],
  privacyPolicyMarkdown: `# 喷子杀手（Troller Breaker）隐私政策 / Privacy Policy

**生效日期 / Effective Date:** 2026-12-16  
**版本 / Version:** v1.1.4  
**开发者 / Developer:** @评论尸  
**个人博客 / Website:** https://1q43.blog  
**联系 X / Contact:** https://x.com/JeffreyCalm

---

## 中文版

### 1. 零开发者服务器原则
「喷子杀手（Troller Breaker）」是一款完全运行在用户本地浏览器中的 Chrome 扩展程序。开发者**不运营任何后端服务器，不收集、不存储、不追踪、也不出售**任何用户数据、API Key、平台账号信息或评论记录。

### 2. 本地存储的数据
以下信息仅保存在你的 Chrome 浏览器本地（\`chrome.storage.local\`）：
- 你自行填写的 AI 模型 API Key、自定义 Base URL 与策略配置（阈值、频率、平台开关与白名单）；
- 近期拉取并判定过的评论队列与处理记录（用于去重、人工复核与「潜在喷子列表」统计）；
- 可选的本地调试诊断日志（默认关闭，导出前自动脱敏，绝不包含 API Key 或登录凭证）。

你可以随时在浏览器中清空扩展数据或卸载本扩展，所有本地数据将立即彻底删除。

### 3. 第三方接口通信说明（BYOK 本地直连）
当你启用监测或手动点击检测时，扩展仅会直接向以下两类目标发起网络请求：
1. **社交平台官方接口**（\`weibo.com\`、\`x.com\`、\`web.okjike.com\` / \`api.ruguoapp.com\`、\`threads.com\` / \`threads.net\`）：使用你浏览器当前的登录会话读取你收到的新评论，并在你授权的策略下执行删评、隐藏回复、折叠或对所有人隐藏操作。会话凭证绝不会被发送至任何其他域名。
2. **你自行选择的 AI 判定服务商**（如 Google Gemini API、OpenAI API、TypeSafe AI 或你自定义的 Base URL）：仅发送待判定的评论正文及原帖摘要用于获取不友善打分，遵循你所选服务商各自的隐私条款。

### 4. 联系方式
如对本隐私政策有任何疑问，请通过 https://1q43.blog 或 https://x.com/JeffreyCalm 联系开发者 @评论尸。

---

## English Version

### 1. Zero Developer Servers
**Troller Breaker** runs entirely inside your local Chrome browser. The developer operates **no backend servers** and **never collects, stores, tracks, or sells** any personal data, API keys, platform credentials, or comment history.

### 2. Data Stored Locally
The following data is stored exclusively in your local browser via \`chrome.storage.local\`:
- Your BYOK AI provider API keys, custom Base URLs, moderation thresholds, platform toggles, and whitelist entries;
- Recently fetched comments and local moderation logs used for deduplication, manual review, and Repeat Offenders tracking;
- Optional local diagnostic debug logs (disabled by default and automatically redacted before export so secrets are never included).

You can clear this data at any time inside the extension or by uninstalling the extension.

### 3. Direct External Requests (BYOK)
When you run checks or enable Auto-Check, the extension communicates directly from your browser with:
1. **Supported social platforms** (\`weibo.com\`, \`x.com\`, \`web.okjike.com\` / \`api.ruguoapp.com\`, \`threads.com\` / \`threads.net\`) using your existing browser session solely to fetch incoming replies and perform moderation actions you configure. Session cookies are never sent to any third party.
2. **Your selected AI Decision API provider** (Google Gemini, OpenAI, TypeSafe AI, or your custom Base URL), transmitting only comment text and optional post context directly to evaluate hostility scores under that provider’s privacy policy.

### 4. Contact
For privacy questions or feedback, contact @评论尸 via https://1q43.blog or https://x.com/JeffreyCalm.
`,
  githubActionsYaml: `name: Release & Publish Chrome Extension

on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v6

      - name: Setup Node.js
        uses: actions/setup-node@v6
        with:
          node-version: '24'

      - name: Install dependencies
        run: npm install --no-audit --no-fund

      - name: Run unit tests
        run: npx tsx --test src/lib/policy.test.ts src/lib/extensionBuilder.test.ts src/lib/extensionZip.test.ts

      - name: Export publish-ready Chrome Extension ZIP
        run: |
          npx tsx -e "
            import fs from 'node:fs';
            import { buildExtensionZipBuffer } from './src/lib/extensionZip';

            buildExtensionZipBuffer().then((buf) => {
              fs.writeFileSync('troller-breaker-chrome-ext.zip', buf);
              console.log('Built troller-breaker-chrome-ext.zip (' + buf.length + ' bytes)');
            });
          "

      - name: Attach ZIP to GitHub Release
        if: startsWith(github.ref, 'refs/tags/v')
        uses: softprops/action-gh-release@v2
        with:
          generate_release_notes: true
          files: troller-breaker-chrome-ext.zip

      - name: Upload & Publish to Chrome Web Store (when CWS secrets configured)
        env:
          EXTENSION_ID: \${{ secrets.CWS_EXTENSION_ID }}
          PUBLISHER_ID: \${{ secrets.CWS_PUBLISHER_ID }}
          CLIENT_ID: \${{ secrets.CWS_CLIENT_ID }}
          CLIENT_SECRET: \${{ secrets.CWS_CLIENT_SECRET }}
          REFRESH_TOKEN: \${{ secrets.CWS_REFRESH_TOKEN }}
        run: |
          if [ -z "\$EXTENSION_ID" ] || [ -z "\$PUBLISHER_ID" ] || [ -z "\$CLIENT_ID" ] || [ -z "\$CLIENT_SECRET" ] || [ -z "\$REFRESH_TOKEN" ]; then
            echo "CWS secrets not fully configured (need CWS_EXTENSION_ID, CWS_PUBLISHER_ID, CWS_CLIENT_ID, CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN); skipping Chrome Web Store upload."
            exit 0
          fi
          npx --yes chrome-webstore-upload-cli --source troller-breaker-chrome-ext.zip
`,
  firstTimeSteps: [
    {
      step: '01',
      title: '本地下载全套 CWS 提交材料包',
      detail:
        '点击右侧「一键打包下载全部 CWS 首次提交材料 (.zip)」，内含 v1.1.4 插件包、中英文文案、隐私政策、权限说明、图标，以及英文版 + 中文版宣传图与 1280×800 截图。',
    },
    {
      step: '02',
      title: '开启 GitHub Pages 发布官网与隐私页',
      detail:
        '仓库已内置 docs/index.html（多语言官网）与 docs/privacy.html（隐私政策页）：推送代码后在 GitHub 仓库 Settings → Pages 选择 Branch: main、Folder: /docs，即可免费获得官网与 HTTPS 隐私页地址（.../privacy.html）。',
    },
    {
      step: '03',
      title: 'Chrome Web Store 提交审核（Public 公开）',
      detail:
        '进入 Chrome Web Store Developer Dashboard 上传压缩包里的 troller-breaker-chrome-ext-v1.1.4.zip，填入文案、权限说明、审核测试指引并上传 assets/en/（英文）或 assets/zh/（中文）图片，选择 Public 提交审核。',
    },
    {
      step: '04',
      title: '审核通过后启用 GitHub Actions 自动发版',
      detail:
        '在 GitHub 仓库 Settings → Secrets 中填入 CWS_EXTENSION_ID / CWS_PUBLISHER_ID / CWS_CLIENT_ID / CWS_CLIENT_SECRET / CWS_REFRESH_TOKEN，以后推送 git tag v1.1.4 即可自动发布商店与 GitHub Release。',
    },
  ],
};

export function buildCwsStoreListingMarkdown(): string {
  const { listing, version, author } = CWS_LAUNCH_KIT;
  return `# Chrome Web Store 首次上架文案（v${version} · Public 公开上架）

> 本文件仅用于本地提交 Chrome Web Store，请勿上传至公开 GitHub 仓库。

## 基础元数据 / Store Listing Metadata

- **Package Version**: \`${version}\`
- **Visibility**: \`Public\`（公开上架）
- **Category**: \`${listing.category}\`
- **Languages**: \`${listing.languages}\`
- **Homepage URL**: ${listing.homepageUrl}
- **Support URL**: ${listing.supportUrl}
- **Privacy Policy URL**: \`https://tb.1q43.blog/privacy.html\`（由本仓库 GitHub Pages \`main / /docs\` + \`docs/CNAME\` 托管）
- **Author**: ${author.name} (${author.xHandle})

---

## 简体中文（zh_CN）

### 扩展名称（${listing.zh.name.length} / 75 字符）
${listing.zh.name}

### 简短简介 Summary（${listing.zh.summary.length} / 132 字符）
${listing.zh.summary}

### 详细描述 Detailed Description
${listing.zh.description}

---

## English（en）

### Extension Name (${listing.en.name.length} / 75 chars)
${listing.en.name}

### Summary (${listing.en.summary.length} / 132 chars)
${listing.en.summary}

### Detailed Description
${listing.en.description}

---

## 商店素材清单（位于压缩包 \`assets/\` 目录，同时提供英文版与中文版）

- \`assets/icon-128x128.png\` — 商店图标（128×128 PNG，必填）
- **English Assets（英文版，CWS 推荐）**：
  - \`assets/en/promo-small-440x280.png\` — Small Promo Tile (440×280 PNG)
  - \`assets/en/promo-marquee-1400x560.png\` — Marquee Promo Tile (1400×560 PNG)
  - \`assets/en/screenshot-1-queue-1280x800.png\` — Screenshot 1: Multi-Platform Queue & AI Scoring (1280×800 PNG)
  - \`assets/en/screenshot-2-settings-1280x800.png\` — Screenshot 2: Per-Platform Modes & BYOK Setup (1280×800 PNG)
- **Chinese Assets（中文版）**：
  - \`assets/zh/promo-small-440x280.png\` — 小型宣传图（440×280 PNG）
  - \`assets/zh/promo-marquee-1400x560.png\` — 大横幅图（1400×560 PNG）
  - \`assets/zh/screenshot-1-queue-1280x800.png\` — 插件截图 1：四平台评论队列与 AI 判定（1280×800 PNG）
  - \`assets/zh/screenshot-2-settings-1280x800.png\` — 插件截图 2：四平台独立策略与 BYOK 多模型设置（1280×800 PNG）
`;
}

export function buildCwsPermissionsAndReviewerMarkdown(): string {
  const { singlePurpose, remoteCodeDeclaration, permissions, dataUsageChecklist, reviewerNotes, version } =
    CWS_LAUNCH_KIT;
  const permBlocks = permissions
    .map((p) => `### \`${p.permission}\` (${p.scope})\n${p.justification}`)
    .join('\n\n');
  const dataUsageLines = dataUsageChecklist.map((line) => `- ${line}`).join('\n');

  return `# Chrome Web Store 权限声明、数据使用与审核测试指引（v${version}）

> 本文件仅用于本地提交 Chrome Web Store Privacy Practices 表单，请勿上传至公开 GitHub 仓库。

## 1. Single Purpose Description（单一用途声明）

${singlePurpose}

## 2. Are you using remote code?（远程代码声明）

选 **No, I am not using remote code.**

说明文案：
${remoteCodeDeclaration}

## 3. Permission Justifications（逐项权限审核理由）

${permBlocks}

## 4. Data Usage 勾选清单

${dataUsageLines}

## 5. Instructions for Reviewers（供 Chrome Web Store 审核员的测试指引）

${reviewerNotes}
`;
}

async function loadBundledLogoImage(): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode bundled icon128 PNG'));
    img.src = `data:image/png;base64,${BUNDLED_ICON_BASE64[128]}`;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function encodeCanvasPng(canvas: HTMLCanvasElement, errorMsg: string): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(errorMsg));
    }, 'image/png');
  });
}

export function getCwsStoreIconBlob(): Blob {
  const bytes = getBundledIconBytes(128);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'image/png' });
}

/**
 * Generates a pixel-exact PNG promotional tile for Chrome Web Store
 * (440x280 Small Promo Tile or 1400x560 Marquee Promo Tile) using the bundled icon (zero network fetches).
 */
export async function renderCwsPromoTileBlob(
  variant: 'small_440x280' | 'marquee_1400x560',
  locale: CwsAssetLocale = 'zh',
): Promise<Blob> {
  const width = variant === 'small_440x280' ? 440 : 1400;
  const height = variant === 'small_440x280' ? 280 : 560;
  const isEn = locale === 'en';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0F172A');
  bg.addColorStop(1, '#1E293B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.fillStyle = 'rgba(217, 56, 41, 0.16)';
  ctx.beginPath();
  if (variant === 'small_440x280') {
    ctx.moveTo(width - 130, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, 130);
  } else {
    ctx.moveTo(width - 360, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, 360);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#D93829';
  ctx.fillRect(0, 0, width, variant === 'small_440x280' ? 4 : 6);

  const logoImg = await loadBundledLogoImage();

  if (variant === 'small_440x280') {
    const logoSize = 68;
    const padX = 32;
    const topY = 38;
    ctx.drawImage(logoImg, padX, topY, logoSize, logoSize);

    if (isEn) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Troller Breaker', padX + logoSize + 18, topY + 32);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('CHROME EXTENSION · v1.1', padX + logoSize + 18, topY + 55);

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Protect real discussions. Filter toxicity.', padX, 152);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Weibo · X · Jike · Threads (Hide for everyone)', padX, 184);
      ctx.fillText('BYOK Gemini Decision · OpenAI · Jev (Local)', padX, 208);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('by @JeffreyCalm · 1q43.blog', padX, 248);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('喷子杀手', padX + logoSize + 18, topY + 32);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('TROLLER BREAKER · v1.1', padX + logoSize + 18, topY + 56);

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('不是为了审查，而是为了维护讨论', padX, 152);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('微博删评 · X 隐藏 · 即刻折叠 · Threads 隐藏', padX, 184);
      ctx.fillText('支持 Gemini / OpenAI / Jev · 本地直连零中转', padX, 208);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('by @评论尸 · 1q43.blog', padX, 248);
    }
  } else {
    const logoSize = 148;
    const padX = 110;
    const centerY = 175;
    ctx.drawImage(logoImg, padX, centerY, logoSize, logoSize);

    const textX = padX + logoSize + 48;
    ctx.fillStyle = '#D93829';
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('TROLLER BREAKER v1.1 · CHROME EXTENSION', textX, 185);

    if (isEn) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Troller Breaker', textX, 258);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Built to protect real discussions — not to censor opinions.', textX, 316);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('Weibo Delete · X Hide Reply · Jike Collapse · Threads Hide for Everyone · BYOK', textX, 366);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('by @JeffreyCalm · https://1q43.blog · x.com/JeffreyCalm', textX, 430);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 64px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('喷子杀手', textX, 260);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('不是为了“审查”，而是为了维护讨论，拒绝阴阳怪气。', textX, 318);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 20px -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText('微博删评 · X 隐藏回复 · 即刻折叠免打扰 · Threads 对所有人隐藏 · BYOK', textX, 366);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('by @评论尸 · https://1q43.blog · x.com/JeffreyCalm', textX, 430);
    }
  }

  return encodeCanvasPng(canvas, 'Failed to encode promo tile PNG');
}

/**
 * Generates crisp pixel-exact 1280x800 Chrome Web Store product screenshots (required by CWS)
 * in either English ('en') or Chinese ('zh'), completely client-side with zero real user data.
 */
export async function renderCwsScreenshotBlob(
  variant: 'queue_1280x800' | 'settings_1280x800',
  locale: CwsAssetLocale = 'zh',
): Promise<Blob> {
  const width = 1280;
  const height = 800;
  const isEn = locale === 'en';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const sans = isEn
    ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    : '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif';
  const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  // Canvas backdrop
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Top crimson accent bar
  ctx.fillStyle = '#D93829';
  ctx.fillRect(0, 0, width, 5);

  // Left sidebar (250px)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 5, 250, height - 5);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(250, 5, 1, height - 5);

  const logoImg = await loadBundledLogoImage();
  ctx.drawImage(logoImg, 24, 28, 40, 40);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 18px ${sans}`;
  ctx.fillText(isEn ? 'Troller Breaker' : '喷子杀手', 76, 47);
  ctx.fillStyle = '#64748B';
  ctx.font = `500 12px ${mono}`;
  ctx.fillText(isEn ? 'Reply Guard · v1.1' : 'Troller Breaker · v1.1', 76, 66);

  const navItems = isEn
    ? [
        { label: 'Comment Queue', active: variant === 'queue_1280x800' },
        { label: 'Repeat Offenders', active: false },
        { label: 'Single Test', active: false },
        { label: 'Activity Log', active: false },
        { label: 'Settings & BYOK', active: variant === 'settings_1280x800' },
      ]
    : [
        { label: '评论队列  Comment Queue', active: variant === 'queue_1280x800' },
        { label: '潜在喷子  Repeat Offenders', active: false },
        { label: '单条测试  Single Test', active: false },
        { label: '处理记录  Moderation Logs', active: false },
        { label: '设置与模型  Settings & BYOK', active: variant === 'settings_1280x800' },
      ];
  navItems.forEach((item, idx) => {
    const y = 104 + idx * 46;
    if (item.active) {
      drawRoundedRect(ctx, 16, y, 218, 38, 8);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 13px ${sans}`;
    } else {
      ctx.fillStyle = '#475569';
      ctx.font = `500 13px ${sans}`;
    }
    ctx.fillText(item.label, 30, y + 24);
  });

  // Sidebar status footer
  drawRoundedRect(ctx, 16, height - 122, 218, 98, 10);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = `600 12px ${sans}`;
  ctx.fillText(isEn ? 'Local-only · Zero servers' : '本地运行 · 零中转服务器', 28, height - 96);
  ctx.fillStyle = '#047857';
  ctx.font = `500 11px ${sans}`;
  ctx.fillText(isEn ? '● Weibo/X/Jike/Threads' : '● 微博/X/即刻/Threads 就绪', 28, height - 72);
  ctx.fillStyle = '#64748B';
  ctx.font = `500 11px ${mono}`;
  ctx.fillText('Gemini Decision · BYOK', 28, height - 48);

  // Main Header
  const mainX = 286;
  const mainW = width - mainX - 36;
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 24px ${sans}`;
  ctx.fillText(
    variant === 'queue_1280x800'
      ? isEn
        ? 'Unified Reply Queue · Filter Toxicity, Keep Real Debate'
        : '四平台统一评论队列 · 精准区分恶意攻击与理性反驳'
      : isEn
        ? 'Per-Platform Moderation Modes & BYOK AI Decision Engine'
        : '四平台独立策略 · 多 AI 模型 BYOK 本地直连设置',
    mainX,
    56,
  );
  ctx.fillStyle = '#64748B';
  ctx.font = `400 14px ${sans}`;
  ctx.fillText(
    variant === 'queue_1280x800'
      ? 'Weibo Delete · X Hide Reply · Jike Collapse · Threads Hide for Everyone — 5-Dimension Scoring'
      : 'Independent Auto-Clean / Flag Only controls · Gemini Decision (2 → 1) / OpenAI / Jev / Custom Base URL',
    mainX,
    82,
  );

  if (variant === 'queue_1280x800') {
    // 3 KPI cards
    const kpis = isEn
      ? [
          { label: 'Scanned Comments', value: '128', sub: 'Last 24h · Auto-whitelists your accounts', color: '#0F172A' },
          { label: 'Handled Unfriendly', value: '16', sub: 'Deleted 6 · Hidden 7 · Collapsed 3', color: '#D93829' },
          { label: 'Flagged for Review', value: '5', sub: 'Marked for manual check in Flag Only mode', color: '#B45309' },
        ]
      : [
          { label: '已检测评论 / Scanned', value: '128', sub: '最近 24 小时 · 自动跳过本人账号', color: '#0F172A' },
          { label: '已处理不友善 / Handled', value: '16', sub: '微博删 6 · X/Threads 隐藏 7 · 即刻折叠 3', color: '#D93829' },
          { label: '标记待复核 / Flagged', value: '5', sub: '标记模式下仅高亮提醒，不自动执行', color: '#B45309' },
        ];
    const cardW = (mainW - 32) / 3;
    kpis.forEach((k, i) => {
      const x = mainX + i * (cardW + 16);
      drawRoundedRect(ctx, x, 108, cardW, 102, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = `500 12px ${sans}`;
      ctx.fillText(k.label, x + 20, 134);

      ctx.fillStyle = k.color;
      ctx.font = `700 30px ${mono}`;
      ctx.fillText(k.value, x + 20, 172);

      ctx.fillStyle = '#64748B';
      ctx.font = `400 11px ${sans}`;
      ctx.fillText(k.sub, x + 20, 196);
    });

    // Queue table container
    drawRoundedRect(ctx, mainX, 232, mainW, 526, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `600 15px ${sans}`;
    ctx.fillText(
      isEn ? 'Live Scoring Preview (Synthetic Sample Data)' : '实时评论判定示例（Synthetic Demo Data）',
      mainX + 24,
      266,
    );

    const rows = isEn
      ? [
          {
            platform: 'X',
            author: '@snarky_reply_a',
            text: 'Wow, another clueless take. Did you even read your own thread before hitting post?',
            verdict: 'Reply Hidden · Hostile Rhetoric',
            metrics: 'Unfriendly 94%  |  Hostility 2.6 / 3.0  |  gemini-decision-2',
            tone: '#D93829',
          },
          {
            platform: 'Weibo',
            author: '@troll_account_b',
            text: 'With quality this terrible, why even bother posting? Absolutely laughable.',
            verdict: 'Deleted · Sarcasm & Mockery',
            metrics: 'Unfriendly 91%  |  Hostility 2.4 / 3.0  |  gemini-decision-2',
            tone: '#D93829',
          },
          {
            platform: 'Threads',
            author: '@cynical_threader',
            text: 'Honestly hilarious that you call this a case study — reads like pure engagement bait.',
            verdict: 'Hidden for everyone · Sarcasm',
            metrics: 'Unfriendly 88%  |  Hostility 2.2 / 3.0  |  gemini-decision-2',
            tone: '#D93829',
          },
          {
            platform: 'X',
            author: '@thoughtful_dev_d',
            text: 'I disagree with point #3 — sample bias may skew the benchmark. Adding a control group helps.',
            verdict: 'Kept · Constructive Disagreement',
            metrics: 'Unfriendly 6%   |  Hostility 0.1 / 3.0  |  Preserved automatically',
            tone: '#047857',
          },
        ]
      : [
          {
            platform: '微博',
            author: '@示例网友A',
            text: '就这水平还出来写长文？连基本常识都搞不懂，真是笑死人了。',
            verdict: '已删除 · 讽刺/嘲笑挖苦',
            metrics: '不友善概率 94%  |  敌意分 2.6 / 3.0',
            tone: '#D93829',
          },
          {
            platform: 'X',
            author: '@sample_reply_b',
            text: 'Wow, another clueless take. Did you even think before hitting post?',
            verdict: '已隐藏回复 · 恶意反问/挑衅',
            metrics: 'Unfriendly 91%  |  Hostility 2.4 / 3.0',
            tone: '#D93829',
          },
          {
            platform: 'Threads',
            author: '@cynical_threader',
            text: '这种水准也好意思发复盘？全篇废话连篇，纯纯蹭流量的吧。',
            verdict: '已对所有人隐藏 · 讽刺挖苦',
            metrics: '不友善概率 88%  |  敌意分 2.2 / 3.0',
            tone: '#D93829',
          },
          {
            platform: '即刻',
            author: '@理性读者D',
            text: '我不太同意第三点的推导，实际数据里样本偏差可能更大，建议补充对照组看看。',
            verdict: '已保留 · 理性反驳/建设性讨论',
            metrics: '不友善概率 6%  |  敌意分 0.1 / 3.0',
            tone: '#047857',
          },
        ];

    rows.forEach((row, idx) => {
      const y = 290 + idx * 112;
      drawRoundedRect(ctx, mainX + 20, y, mainW - 40, 96, 10);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      // Left status accent stripe
      ctx.fillStyle = row.tone;
      ctx.fillRect(mainX + 20, y + 14, 4, 68);

      ctx.fillStyle = '#0F172A';
      ctx.font = `600 13px ${sans}`;
      ctx.fillText(`[${row.platform}]  ${row.author}`, mainX + 38, y + 28);

      // Verdict text (right aligned)
      ctx.fillStyle = row.tone;
      ctx.font = `600 12px ${sans}`;
      const vw = ctx.measureText(row.verdict).width;
      ctx.fillText(row.verdict, mainX + mainW - 42 - vw, y + 28);

      ctx.fillStyle = '#334155';
      ctx.font = `400 14px ${sans}`;
      ctx.fillText(row.text, mainX + 38, y + 56);

      ctx.fillStyle = '#64748B';
      ctx.font = `500 12px ${mono}`;
      ctx.fillText(row.metrics, mainX + 38, y + 80);
    });
  } else {
    // Screenshot 2: Per-platform policy + BYOK provider setup
    drawRoundedRect(ctx, mainX, 112, mainW, 250, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `600 16px ${sans}`;
    ctx.fillText(
      isEn
        ? '1. Independent Per-Platform Moderation Modes (Auto-Clean / Flag Only)'
        : '1. 四平台独立开关与执行模式（清理模式 / 标记模式）',
      mainX + 24,
      146,
    );

    const platforms = isEn
      ? [
          {
            title: 'Weibo · weibo.com',
            action: 'Auto-delete unfriendly comments',
            mode: 'Auto-Clean (Delete)',
            badgeColor: '#D93829',
          },
          {
            title: 'X · x.com',
            action: 'Native Hide reply moderation',
            mode: 'Auto-Clean (Hide reply)',
            badgeColor: '#0F172A',
          },
          {
            title: 'Jike · web.okjike.com',
            action: 'Collapse & mute notifications',
            mode: 'Flag Only (Manual Review)',
            badgeColor: '#B45309',
          },
          {
            title: 'Threads · threads.com',
            action: 'Native Hide for everyone',
            mode: 'Auto-Clean (Hide for everyone)',
            badgeColor: '#6D28D9',
          },
        ]
      : [
          {
            title: '微博 · weibo.com',
            action: '自动删除不友善评论',
            mode: '清理模式 (删评)',
            badgeColor: '#D93829',
          },
          {
            title: 'X · x.com',
            action: '调用原生隐藏回复 (Hide reply)',
            mode: '清理模式 (隐藏回复)',
            badgeColor: '#0F172A',
          },
          {
            title: '即刻 · web.okjike.com',
            action: '自动折叠评论并设为不再通知',
            mode: '标记模式 (仅标记)',
            badgeColor: '#B45309',
          },
          {
            title: 'Threads · threads.com',
            action: '调用原生对所有人隐藏 (Hide for everyone)',
            mode: '清理模式 (对所有人隐藏)',
            badgeColor: '#6D28D9',
          },
        ];
    const pW = (mainW - 64) / 2;
    const pH = 82;
    platforms.forEach((p, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = mainX + 24 + col * (pW + 16);
      const y = 166 + row * (pH + 12);
      drawRoundedRect(ctx, x, y, pW, pH, 10);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 14px ${sans}`;
      ctx.fillText(p.title, x + 16, y + 28);

      ctx.fillStyle = '#475569';
      ctx.font = `400 12px ${sans}`;
      ctx.fillText(p.action, x + 16, y + 50);

      ctx.fillStyle = p.badgeColor;
      ctx.font = `600 12px ${sans}`;
      ctx.fillText(p.mode, x + 16, y + 70);
    });

    // Bottom card: BYOK Multi-Provider settings
    drawRoundedRect(ctx, mainX, 386, mainW, 372, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `600 16px ${sans}`;
    ctx.fillText(
      isEn
        ? '2. Strict BYOK · Multi-Provider AI Decision Engine & Custom Base URL'
        : '2. 严格 BYOK · 多 AI 决策模型与自定义接口地址',
      mainX + 24,
      424,
    );
    ctx.fillStyle = '#64748B';
    ctx.font = `400 13px ${sans}`;
    ctx.fillText(
      isEn
        ? 'Keys stay strictly in local chrome.storage.local and connect directly to your chosen provider — zero developer servers.'
        : '密钥仅保存在本地 chrome.storage.local，直接从浏览器请求你选择的模型服务商，零开发者服务器中转。',
      mainX + 24,
      450,
    );

    const fields = isEn
      ? [
          {
            label: 'AI Decision Provider',
            value: 'Google Gemini Decision (Recommended · 20,000 free checks/day per key)',
          },
          {
            label: 'Model ID (Automatic Quota Fallback)',
            value: 'gemini-decision-2   (Auto-falls back to gemini-decision-1 when full)',
          },
          {
            label: 'API Base URL',
            value: 'https://generativelanguage.googleapis.com/v1beta   (Custom proxy ready)',
          },
          {
            label: 'Local API Key (Stored Locally Only)',
            value: '••••••••••••••••••••••••••••••••••••   [Test Connection]   [Save]',
          },
        ]
      : [
          {
            label: '决策模型服务商 / Decision Provider',
            value: 'Google Gemini Decision（推荐 · 单 Key 免费日检 2 万条）',
          },
          {
            label: '模型名称 / Model ID',
            value: 'gemini-decision-2  （限额满自动降级至 gemini-decision-1）',
          },
          {
            label: '接口地址 / Base URL',
            value: 'https://generativelanguage.googleapis.com/v1beta   （支持自定义中转站 / 本地代理）',
          },
          {
            label: '本地 API Key（仅存于本机）',
            value: '••••••••••••••••••••••••••••••••••••   [测试连接]   [保存设置]',
          },
        ];
    fields.forEach((f, idx) => {
      const y = 478 + idx * 66;
      ctx.fillStyle = '#475569';
      ctx.font = `600 12px ${sans}`;
      ctx.fillText(f.label, mainX + 24, y);

      drawRoundedRect(ctx, mainX + 24, y + 10, mainW - 48, 38, 8);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `500 13px ${mono}`;
      ctx.fillText(f.value, mainX + 38, y + 34);
    });
  }

  return encodeCanvasPng(canvas, `Failed to encode screenshot ${variant} (${locale})`);
}

/**
 * Bundles every asset and document required for first-time Chrome Web Store submission
 * (including both English and Chinese graphics) into one local-only ZIP archive.
 */
export async function buildCwsSubmissionKitZipBlob(
  policy?: Partial<GuardPolicyConfig>,
): Promise<Blob> {
  const [
    extZipBytes,
    promoSmallEn,
    promoMarqueeEn,
    shotQueueEn,
    shotSettingsEn,
    promoSmallZh,
    promoMarqueeZh,
    shotQueueZh,
    shotSettingsZh,
  ] = await Promise.all([
    buildClientExtensionZipBytes(policy),
    renderCwsPromoTileBlob('small_440x280', 'en'),
    renderCwsPromoTileBlob('marquee_1400x560', 'en'),
    renderCwsScreenshotBlob('queue_1280x800', 'en'),
    renderCwsScreenshotBlob('settings_1280x800', 'en'),
    renderCwsPromoTileBlob('small_440x280', 'zh'),
    renderCwsPromoTileBlob('marquee_1400x560', 'zh'),
    renderCwsScreenshotBlob('queue_1280x800', 'zh'),
    renderCwsScreenshotBlob('settings_1280x800', 'zh'),
  ]);

  const zip = new JSZip();
  zip.file(CWS_EXTENSION_ARCHIVE_NAME, extZipBytes);
  zip.file('01-STORE-LISTING-ZH-EN.md', buildCwsStoreListingMarkdown());
  zip.file('02-PRIVACY-POLICY.md', CWS_LAUNCH_KIT.privacyPolicyMarkdown);
  zip.file('03-PERMISSIONS-AND-REVIEWER-GUIDE.md', buildCwsPermissionsAndReviewerMarkdown());
  zip.file('assets/icon-128x128.png', getBundledIconBytes(128));
  // English CWS assets
  zip.file('assets/en/promo-small-440x280.png', new Uint8Array(await promoSmallEn.arrayBuffer()));
  zip.file('assets/en/promo-marquee-1400x560.png', new Uint8Array(await promoMarqueeEn.arrayBuffer()));
  zip.file('assets/en/screenshot-1-queue-1280x800.png', new Uint8Array(await shotQueueEn.arrayBuffer()));
  zip.file(
    'assets/en/screenshot-2-settings-1280x800.png',
    new Uint8Array(await shotSettingsEn.arrayBuffer()),
  );
  // Chinese CWS assets
  zip.file('assets/zh/promo-small-440x280.png', new Uint8Array(await promoSmallZh.arrayBuffer()));
  zip.file('assets/zh/promo-marquee-1400x560.png', new Uint8Array(await promoMarqueeZh.arrayBuffer()));
  zip.file('assets/zh/screenshot-1-queue-1280x800.png', new Uint8Array(await shotQueueZh.arrayBuffer()));
  zip.file(
    'assets/zh/screenshot-2-settings-1280x800.png',
    new Uint8Array(await shotSettingsZh.arrayBuffer()),
  );

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/zip' });
}
