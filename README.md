<div align="center">
  <img src="public/icons/icon128.png" alt="喷子杀手 Troller Breaker Logo" width="88" height="88" />
  <h1>喷子杀手 · Troller Breaker</h1>
  <p><strong>微博自动删评 · X 原生隐藏回复 · 即刻折叠免打扰 · Threads 对所有人隐藏 — 面向创作者的开源 AI 评论区守护 Chrome 插件（v1.1.4 · 严格 BYOK）</strong></p>
  <p><em>AI-powered comment moderator for Weibo, X (Twitter), Jike, and Threads — built to protect real discussions, not to censor different opinions.</em></p>
  <p>
    <a href="#简体中文">简体中文</a> ·
    <a href="#english">English</a> ·
    <a href="#非-chrome-web-store-模式安装指引">非商店安装指引</a> ·
    <a href="#install-without-chrome-web-store-load-unpacked">Load Unpacked Guide</a>
  </p>
</div>

---

<a id="简体中文"></a>

## 简体中文

> **不是为了“审查”，而是为了维护讨论，拒绝阴阳怪气。**

**喷子杀手（Troller Breaker）** 是一款运行在本地 Chrome 浏览器中的开源 Manifest V3 扩展程序，帮助内容创作者自动识别并处理来自 **微博（Weibo）**、**X（Twitter）**、**即刻（Jike）** 和 **Threads** 的低质情绪垃圾与恶意评论，同时完整保留理性反驳、不同观点与建设性讨论。

### 核心能力

| 平台 | 支持动作 | 策略控制 |
| --- | --- | --- |
| **微博 (`weibo.com`)** | 自动删除评论 / 仅标记 | 独立开关 · 清理模式 / 标记模式 |
| **X (`x.com`)** | 原生隐藏回复 (Hide reply) / 仅标记 | 独立开关 · 清理模式 / 标记模式 |
| **即刻 (`web.okjike.com`)** | 自动折叠 + 设为不再通知 / 仅标记 | 独立开关 · 清理模式 / 标记模式 |
| **Threads (`threads.com`)** | 原生对所有人隐藏 (Hide for everyone) / 仅标记 | 独立开关 · 清理模式 / 标记模式 |

- **专注过滤低质敌意，不误伤正常争论**：基于校准后的 Decision 模型，从 5 个维度独立打分——**吹毛求疵/挑刺、恶意反问/阴阳怪气、挑衅/引战、辱骂/人身攻击、讽刺/嘲笑挖苦**；可自由调节不友善概率阈值与最低敌意分。
- **严格 BYOK（自带密钥），零开发者服务器**：
  - 支持 **Google Gemini Decision**（推荐，默认优先调用 Decision 2，限额满后自动降级至 Decision 1；持有 Google 账号即可在 [Google AI Studio](https://aistudio.google.com/app/api-keys) 获取 API Key，目前 Google 免费层级为 Decision 2 和 Decision 1 每个 Key 每日提供 1 万次调用额度，单 Key 可满足每日 2 万条评论检查）、**OpenAI Decisions API**、**TypeSafe Jev**，并支持自定义 Base URL / 中转站 / 本地代理。
  - 所有 API Key、策略设置、评论队列和日志**仅保存在你的本地 Chrome 浏览器**（`chrome.storage.local`），绝不经过任何开发者中转服务器。
- **完善的防误伤与管理机制**：
  - 自动识别各平台已登录的博主本人账号并加入白名单，支持手动跨平台白名单。
  - 自动汇总高频恶意账号（恶意评论 > 3 次）至「潜在喷子列表」，支持一键加白名单或导出 CSV。
  - 批量清理包含友善评论时强制弹窗二次确认；大批量操作自动按 10 条/批间隔执行，避免平台风控。
  - 支持 **简体中文 / 繁體中文 / English / Tiếng Việt / 日本語 / 한국어** 六语界面（默认跟随浏览器语言），内置可一键脱敏导出的调试模式日志。

---

### 非 Chrome Web Store 模式安装指引

如果你希望跳过 Chrome 网上应用店，直接安装开源版本（或体验最新构建），按以下任意一种方式即可在 1 分钟内完成安装：

#### 方式一：从 GitHub Releases 下载安装包（推荐，无需开发工具）

1. 前往本仓库右侧的 **[Releases](../../releases)** 页面，下载最新版本附带的 **`troller-breaker-chrome-ext.zip`**。
2. 将压缩包完整解压到一个**不会随意删除的固定目录**（例如 `~/ChromeExtensions/troller-breaker`）。
   > 注意：Chrome 会直接从该目录读取插件，请勿删除或移动解压后的文件夹。
3. 打开 Chrome 浏览器，在地址栏输入 **`chrome://extensions`** 并按回车。
4. 打开页面右上角的 **「开发者模式（Developer mode）」** 开关。
5. 点击左上角的 **「加载已解压的扩展程序（Load unpacked）」**，选择刚刚解压出来的文件夹（包含 `manifest.json` 的那一层目录）。
6. 安装成功后会自动打开首次配置引导页，建议同时点击浏览器右上角拼图图标，将 **喷子杀手** 固定（Pin）到工具栏。

> **如何升级版本**：下载新版 ZIP 解压覆盖原目录后，回到 `chrome://extensions` 点击插件卡片右下角的刷新按钮即可，所有本地配置、API Key 与白名单都会保留。

#### 方式二：从源码本地构建（适合开发者）

确保本地已安装 **Node.js 20+**，然后执行：

```bash
git clone https://github.com/Pls-1q43/Troller-Breaker.git
cd Troller-Breaker
npm install
```

方式 A — 直接通过脚本一键导出 `troller-breaker-chrome-ext.zip`：

```bash
npx tsx -e "
import fs from 'node:fs';
import { buildExtensionZipBuffer } from './src/lib/extensionZip';
buildExtensionZipBuffer().then((buf) => {
  fs.writeFileSync('troller-breaker-chrome-ext.zip', buf);
  console.log('Exported troller-breaker-chrome-ext.zip (' + buf.length + ' bytes)');
});
"
```

方式 B — 启动本地网页控制台并可视化打包下载：

```bash
npm run dev
# 浏览器打开 http://localhost:3000 -> 切换到「Chrome 插件与源码」标签页 -> 点击「打包下载 (.zip)」
```

解压生成的 `troller-breaker-chrome-ext.zip` 后，按方式一的第 3–6 步加载即可。

---

### 快速上手与 API Key 配置

1. **选择平台与模式**：在引导页或「设置」中勾选要守护的平台（微博 / X / 即刻 / Threads）。初次使用建议先选 **标记模式（仅标记，不执行删评或隐藏）** 观察几轮准确率，满意后再切到 **清理模式**。
2. **填入你自己的 AI 模型 API Key**：
   - 默认推荐 **Google Gemini Decision**（优先 `gemini-decision-2`，限额满自动降级至 `gemini-decision-1`）：前往 [Google AI Studio](https://aistudio.google.com/app/api-keys) 创建 API Key 粘贴即可；目前 Google 免费层级为 Decision 2 和 Decision 1 每个 Key 每日提供 1 万次调用额度，单 Key 可满足每日 2 万条评论检查。
   - 也支持 **OpenAI Decisions API**、**TypeSafe Jev** 或任意兼容自定义 Base URL（例如公司代理或本地网关）。
3. **保持平台登录状态**：在同一个 Chrome 浏览器中正常登录 `weibo.com`、`x.com`、`web.okjike.com` 或 `threads.com`，插件会自动复用浏览器会话拉取你收到的新评论。

---

### 隐私与安全声明

- **无后端服务器**：开发者不运营任何中转或统计服务器，不收集任何个人身份信息、Cookie、API Key 或评论内容。
- **最小权限与定向通信**：扩展仅向你启用的社交平台官方接口（`weibo.com`、`x.com`、`api.ruguoapp.com`、`threads.com` / `threads.net`）以及你自行指定的 AI 模型接口直连通信。
- **开源可审计**：插件的所有 `manifest.json`、Service Worker、UI 与打包脚本均可在本仓库直接审查，源码中不含任何内置密钥或远程动态代码。

### 开发与测试

```bash
# 运行单元测试（策略规则、插件构建与后台逻辑、ZIP 打包）
npx tsx --test src/lib/policy.test.ts src/lib/extensionBuilder.test.ts src/lib/extensionZip.test.ts

# TypeScript 类型检查
npm run lint

# 构建网页控制台
npm run build
```

### 作者与联系

- **作者**：[@评论尸](https://x.com/JeffreyCalm)
- **个人博客**：[https://1q43.blog](https://1q43.blog)
- **X (Twitter)**：[https://x.com/JeffreyCalm](https://x.com/JeffreyCalm)

---

<a id="english"></a>

## English

> **Built to protect real discussions—not to censor different opinions.**

**Troller Breaker** is an open-source Manifest V3 Chrome extension for creators who want constructive comment sections on **Weibo**, **X (Twitter)**, **Jike**, and **Threads**. It detects nitpicking, passive-aggressive rhetoric, provocation, insults, and sarcasm using calibrated AI Decision models while keeping respectful disagreement and honest feedback intact.

### Key Features

| Platform | Moderation Action | Policy Control |
| --- | --- | --- |
| **Weibo (`weibo.com`)** | Auto-delete comment / Flag only | Per-platform toggle · Auto-Clean / Flag Only |
| **X (`x.com`)** | Native Hide reply / Flag only | Per-platform toggle · Auto-Clean / Flag Only |
| **Jike (`web.okjike.com`)** | Collapse & mute notifications / Flag only | Per-platform toggle · Auto-Clean / Flag Only |
| **Threads (`threads.com`)** | Native Hide for everyone / Flag only | Per-platform toggle · Auto-Clean / Flag Only |

- **Nuanced 5-Dimension Hostility Scoring**: Evaluates nitpicking, hostile rhetorical questions, provocation/baiting, insults/personal attacks, and sarcasm/mockery with user-tunable probability thresholds and minimum hostility scores.
- **Strict BYOK (Bring Your Own Key) & Zero Developer Servers**:
  - Supports **Google Gemini Decision** (recommended — prioritizes Decision 2 and auto-falls back to Decision 1 when quota is full; Google’s free tier via [Google AI Studio](https://aistudio.google.com/app/api-keys) provides 10,000 calls/day per key for Decision 2 and 10,000/day for Decision 1, covering 20,000 comment checks/day with a single key), **OpenAI Decisions API**, **TypeSafe Jev**, and custom Base URLs / local proxies.
  - All API keys, settings, whitelists, and moderation logs remain strictly inside your local Chrome storage (`chrome.storage.local`).
- **Built-in Safeguards**:
  - Automatically detects and whitelists your own logged-in accounts across platforms, plus manual whitelisting.
  - Tracks **Repeat Offenders** (> 3 hostile comments) with one-click whitelisting and CSV export.
  - Double-confirmation warning whenever a bulk clean includes friendly replies, plus chunked execution (10 items/batch) to avoid platform rate limits.
  - Full **6-language UI** (Simplified Chinese, Traditional Chinese, English, Vietnamese, Japanese, Korean — auto-matches browser language) and an optional opt-in Debug Mode with automatic secret redaction.

---

<a id="install-without-chrome-web-store-load-unpacked"></a>

### Install Without Chrome Web Store (Load Unpacked)

You can install Troller Breaker directly in Chrome without using the Chrome Web Store:

#### Option 1: Download Pre-Built ZIP from GitHub Releases (Recommended)

1. Open the **[Releases](../../releases)** page of this repository and download **`troller-breaker-chrome-ext.zip`**.
2. Extract the archive into a permanent local folder (e.g. `~/ChromeExtensions/troller-breaker`).
   > Keep this folder in place—Chrome loads the unpacked extension directly from it.
3. Open Chrome and navigate to **`chrome://extensions`**.
4. Toggle **Developer mode** ON (top-right corner).
5. Click **Load unpacked** (top-left) and select the extracted folder containing `manifest.json`.
6. Pin **Troller Breaker** to your Chrome toolbar and complete the onboarding wizard that opens automatically.

> **Updating**: Download the newer ZIP, overwrite the extracted folder, and click the reload button on the extension card in `chrome://extensions`. Your local settings and API keys are preserved.

#### Option 2: Build Locally From Source

Requires **Node.js 20+**:

```bash
git clone https://github.com/Pls-1q43/Troller-Breaker.git
cd Troller-Breaker
npm install

# Export troller-breaker-chrome-ext.zip directly via CLI
npx tsx -e "
import fs from 'node:fs';
import { buildExtensionZipBuffer } from './src/lib/extensionZip';
buildExtensionZipBuffer().then((buf) => {
  fs.writeFileSync('troller-breaker-chrome-ext.zip', buf);
  console.log('Exported troller-breaker-chrome-ext.zip (' + buf.length + ' bytes)');
});
"
```

Or launch the local web studio (`npm run dev`), open `http://localhost:3000`, switch to **Chrome 插件与源码**, and download the ZIP directly in your browser. Then follow steps 3–6 above to load it in Chrome.

---

### Privacy & Security

- **Zero backend servers**: No telemetry, no analytics, no remote code, and no proxy servers operated by the author.
- **Direct browser-to-API requests**: Your browser talks directly to the social platforms you are signed into (`weibo.com`, `x.com`, `api.ruguoapp.com`, `threads.com` / `threads.net`) and your chosen AI provider endpoint.
- **Zero bundled keys**: Every generated extension package ships with empty `apiKey` fields.

### Author & License

- **Author**: [@评论尸](https://x.com/JeffreyCalm)
- **Blog**: [https://1q43.blog](https://1q43.blog)
- **X (Twitter)**: [https://x.com/JeffreyCalm](https://x.com/JeffreyCalm)
- **License**: [MITNC-1.0 (MIT + NO CLAUDE License)](./LICENSE)
