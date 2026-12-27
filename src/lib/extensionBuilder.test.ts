import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildExtensionFiles } from './extensionBuilder';
import { CWS_LAUNCH_KIT } from './cwsLaunchKit';
import { generateShieldIconPng } from './pngIcon';

test('buildExtensionFiles produces a v1.1.5 multi-provider i18n BYOK MV3 extension with zero hardcoded API keys', () => {
  const files = buildExtensionFiles({
    unfriendlyThreshold: 0.78,
    minHostilityScore: 1.5,
    pollIntervalMinutes: 5,
    autoWhitelistSelf: true,
    language: 'auto',
    decisionProvider: {
      activeProvider: 'openai',
      providers: {
        gemini: {
          model: 'gemini-decision-2',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        },
        openai: {
          model: 'gpt-6-luna',
          baseUrl: 'https://relay.example.com/v1',
        },
        jev: {
          model: 'jev-latest',
          baseUrl: 'https://api.typesafe.ai/v1',
        },
      },
    },
    platforms: {
      weibo: { enabled: true, mode: 'auto' },
      x: { enabled: true, mode: 'spare' },
      jike: { enabled: false, mode: 'auto' },
      threads: { enabled: true, mode: 'auto' },
    },
    whitelistUsers: ['测试白名单'],
  });

  const paths = files.map((f) => f.path);
  assert.equal(files.length, 17, 'Expected 17 source files in v1.1.5 extension');
  for (const required of [
    'manifest.json',
    '_locales/zh_CN/messages.json',
    '_locales/zh_TW/messages.json',
    '_locales/en/messages.json',
    '_locales/vi/messages.json',
    '_locales/ja/messages.json',
    '_locales/ko/messages.json',
    'i18n.js',
    'background.js',
    'content.js',
    'popup.html',
    'popup.css',
    'popup.js',
    'options.html',
    'options.css',
    'options.js',
    'README.md',
  ]) {
    assert.ok(paths.includes(required), `Missing required extension file: ${required}`);
  }

  // Ensure NO file contains any real or placeholder API key or localhost:3000 relay,
  // and validate syntax of every JS and JSON file.
  for (const file of files) {
    assert.equal(file.content.includes('AIza'), false, `${file.path} must never contain a Gemini API key`);
    assert.equal(file.content.includes('sk-proj-'), false, `${file.path} must never contain an OpenAI key`);
    assert.equal(
      file.content.includes('localhost:3000'),
      false,
      `${file.path} must not depend on localhost:3000 relay`,
    );
    if (file.path.endsWith('.js')) {
      new vm.Script(file.content, { filename: file.path });
    }
    if (file.path.endsWith('.json')) {
      JSON.parse(file.content);
    }
  }

  const manifestEntry = files.find((f) => f.path === 'manifest.json')!;
  const manifest = JSON.parse(manifestEntry.content);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '1.1.5');
  assert.equal(manifest.default_locale, 'zh_CN');
  assert.equal(manifest.background.type, undefined, 'Classic SW required for importScripts("i18n.js")');
  assert.equal(manifest.options_ui.open_in_tab, true);
  assert.equal(
    manifest.permissions.includes('tabs'),
    false,
    'Must not request unused tabs permission (CWS Purple Potassium)',
  );
  assert.equal(
    manifest.host_permissions.includes('https://m.weibo.cn/*'),
    false,
    'Must not request unused m.weibo.cn host permission',
  );
  assert.equal(
    manifest.host_permissions.includes('https://openrouter.ai/*'),
    false,
    'Must not request unused openrouter.ai default host permission',
  );
  for (const host of [
    'https://weibo.com/*',
    'https://x.com/*',
    'https://twitter.com/*',
    'https://abs.twimg.com/*',
    'https://web.okjike.com/*',
    'https://api.ruguoapp.com/*',
    'https://*.threads.com/*',
    'https://*.threads.net/*',
    'https://static.cdninstagram.com/*',
    'https://generativelanguage.googleapis.com/*',
    'https://api.openai.com/*',
    'https://api.typesafe.ai/*',
  ]) {
    assert.ok(manifest.host_permissions.includes(host), `Missing host permission: ${host}`);
  }
  assert.ok(
    Array.isArray(manifest.optional_host_permissions) &&
      manifest.optional_host_permissions.includes('https://*/*'),
    'Missing optional_host_permissions for custom Base URLs',
  );

  // Validate i18n.js runtime behavior, 6-language key parity, and level-1 pipe separators
  const i18nFile = files.find((f) => f.path === 'i18n.js')!;
  const sandbox: Record<string, unknown> = {
    globalThis: {} as Record<string, unknown>,
    chrome: { i18n: { getUILanguage: () => 'en-US' } },
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(i18nFile.content, sandbox, { filename: 'i18n.js' });
  const cgI18n = sandbox.CG_I18N as {
    MESSAGES: Record<'zh' | 'zh-TW' | 'en' | 'vi' | 'ja' | 'ko', Record<string, string>>;
    resolveLocale: (pref?: string, browserLang?: string) => 'zh' | 'zh-TW' | 'en' | 'vi' | 'ja' | 'ko';
    t: (lang: string, key: string, vars?: Record<string, string | number>) => string;
  };
  assert.ok(cgI18n && cgI18n.MESSAGES);
  const zhKeys = Object.keys(cgI18n.MESSAGES.zh).sort();
  for (const lang of ['zh-TW', 'en', 'vi', 'ja', 'ko'] as const) {
    assert.deepEqual(
      zhKeys,
      Object.keys(cgI18n.MESSAGES[lang]).sort(),
      `zh and ${lang} i18n dictionaries must have identical keys`,
    );
  }
  assert.equal(cgI18n.resolveLocale('auto'), 'en');
  assert.equal(cgI18n.resolveLocale('auto', 'zh-TW'), 'zh-TW');
  assert.equal(cgI18n.resolveLocale('auto', 'zh-HK'), 'zh-TW');
  assert.equal(cgI18n.resolveLocale('auto', 'zh-Hant'), 'zh-TW');
  assert.equal(cgI18n.resolveLocale('auto', 'zh-CN'), 'zh');
  assert.equal(cgI18n.resolveLocale('auto', 'vi-VN'), 'vi');
  assert.equal(cgI18n.resolveLocale('auto', 'ja-JP'), 'ja');
  assert.equal(cgI18n.resolveLocale('auto', 'ko-KR'), 'ko');
  assert.equal(cgI18n.resolveLocale('zh'), 'zh');
  assert.equal(cgI18n.resolveLocale('zh-TW'), 'zh-TW');
  assert.equal(cgI18n.resolveLocale('en'), 'en');
  assert.equal(cgI18n.resolveLocale('vi'), 'vi');
  assert.equal(cgI18n.resolveLocale('ja'), 'ja');
  assert.equal(cgI18n.resolveLocale('ko'), 'ko');
  assert.equal(cgI18n.MESSAGES.zh.appName, '喷子杀手');
  assert.equal(cgI18n.MESSAGES['zh-TW'].appName, '噴子殺手');
  assert.equal(cgI18n.MESSAGES.en.appName, 'Troller Breaker');
  assert.equal(cgI18n.MESSAGES.vi.appName, 'Troller Breaker');
  assert.equal(cgI18n.MESSAGES.ja.appName, 'Troller Breaker');
  assert.equal(cgI18n.MESSAGES.ko.appName, 'Troller Breaker');
  assert.ok(cgI18n.MESSAGES.zh.notifTitleDelete.includes('喷子杀手'));
  assert.ok(cgI18n.MESSAGES['zh-TW'].notifTitleDelete.includes('噴子殺手'));
  assert.ok(cgI18n.MESSAGES.en.notifTitleDelete.includes('Troller Breaker'));
  assert.ok(cgI18n.MESSAGES.vi.notifTitleDelete.includes('Troller Breaker'));
  assert.ok(cgI18n.MESSAGES.ja.notifTitleDelete.includes('Troller Breaker'));
  assert.ok(cgI18n.MESSAGES.ko.notifTitleDelete.includes('Troller Breaker'));
  const localeChecks = [
    { path: '_locales/zh_CN/messages.json', brand: '喷子杀手', label: 'zh' },
    { path: '_locales/zh_TW/messages.json', brand: '噴子殺手', label: 'zh-TW' },
    { path: '_locales/en/messages.json', brand: 'Troller Breaker', label: 'en' },
    { path: '_locales/vi/messages.json', brand: 'Troller Breaker', label: 'vi' },
    { path: '_locales/ja/messages.json', brand: 'Troller Breaker', label: 'ja' },
    { path: '_locales/ko/messages.json', brand: 'Troller Breaker', label: 'ko' },
  ];
  // Chrome Web Store strict manifest length limits (name <= 75, description <= 132)
  for (const lc of localeChecks) {
    const parsedLocale = JSON.parse(files.find((f) => f.path === lc.path)!.content);
    assert.ok(parsedLocale.extName.message.includes(lc.brand), `${lc.label} extName missing brand`);
    assert.ok(parsedLocale.extName.message.length <= 75, `${lc.label} extName exceeds 75 chars`);
    assert.ok(
      parsedLocale.extDescription.message.length <= 132,
      `${lc.label} extDescription exceeds 132 chars`,
    );
  }
  assert.equal(manifest.homepage_url, 'https://tb.1q43.blog');
  for (const file of files) {
    assert.equal(file.content.includes('清评卫士'), false, `${file.path} should not contain old Chinese brand name`);
    assert.equal(file.content.includes('Comment Guard'), false, `${file.path} should not contain old English brand name`);
  }
  // Level-1 pipe separator in rowMetrics across all 6 languages
  for (const lang of ['zh', 'zh-TW', 'en', 'vi', 'ja', 'ko'] as const) {
    assert.ok(cgI18n.MESSAGES[lang].rowMetrics.includes(' | '), `${lang} rowMetrics missing " | "`);
  }

  // Verify every data-i18n and data-i18n-placeholder attribute in HTML exists in all 6 languages
  for (const htmlPath of ['popup.html', 'options.html']) {
    const html = files.find((f) => f.path === htmlPath)!.content;
    const keys = [
      ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-i18n-placeholder="([^"]+)"/g)].map((m) => m[1]),
    ];
    for (const k of keys) {
      for (const lang of ['zh', 'zh-TW', 'en', 'vi', 'ja', 'ko'] as const) {
        assert.ok(k in cgI18n.MESSAGES[lang], `Missing ${lang} i18n key "${k}" referenced in ${htmlPath}`);
      }
    }
  }

  const bg = files.find((f) => f.path === 'background.js')!;
  assert.ok(bg.content.includes("importScripts('i18n.js')"));
  assert.ok(bg.content.includes('"apiKey": ""'));
  assert.ok(bg.content.includes('https://generativelanguage.googleapis.com/v1beta'));
  assert.ok(bg.content.includes('https://api.openai.com/v1'));
  assert.ok(bg.content.includes('https://api.typesafe.ai/v1'));
  assert.ok(bg.content.includes('https://relay.example.com/v1'));
  assert.ok(bg.content.includes("'x-goog-api-key': key"));
  assert.ok(bg.content.includes('Authorization: `Bearer ${key}`'));
  assert.ok(bg.content.includes('evaluateWithDecisionProvider'));
  // Weibo received comments (never outbox myCmt) and real destroyComment endpoint (never dead 404 comments/destroy)
  assert.ok(bg.content.includes('https://weibo.com/ajax/message/cmt?subtype=0&page=1'));
  assert.equal(bg.content.includes('/ajax/message/myCmt'), false);
  assert.ok(bg.content.includes('https://weibo.com/ajax/statuses/destroyComment'));
  assert.equal(bg.content.includes('https://weibo.com/ajax/comments/destroy'), false);
  // X received replies + Hide reply (ModerateTweet)
  assert.ok(bg.content.includes('https://x.com/i/api/2/notifications/mentions.json'));
  assert.ok(bg.content.includes('ModerateTweet'));
  assert.ok(bg.content.includes('hide_reply'));
  // Jike notifications + Collapse & Mute (never delete/remove)
  assert.ok(bg.content.includes('https://api.ruguoapp.com/1.0/notifications/list'));
  assert.ok(bg.content.includes('https://api.ruguoapp.com/1.0/comments/hide'));
  assert.ok(bg.content.includes('https://api.ruguoapp.com/1.0/notifications/stop'));
  assert.ok(bg.content.includes('collapseAndMuteJikeComment'));
  assert.ok(bg.content.includes('collapse_and_mute'));
  assert.equal(bg.content.includes('comments/remove'), false);
  // Threads received replies (SSR /activity/replies) + GraphQL Hide for everyone
  assert.ok(bg.content.includes('fetchThreadsReceivedReplies'));
  assert.ok(bg.content.includes('hideThreadsReplyForEveryone'));
  assert.ok(bg.content.includes('hide_for_everyone'));
  assert.ok(bg.content.includes('/activity/replies'));
  assert.ok(bg.content.includes('/api/graphql'));
  // Auto-whitelist owner account & Potential Troll List
  assert.ok(bg.content.includes('parseWeiboSupCookie'));
  assert.ok(bg.content.includes('https://api.ruguoapp.com/1.0/users/profile'));
  assert.ok(bg.content.includes('"autoWhitelistSelf": true'));
  assert.ok(bg.content.includes('isSelfAccount'));
  assert.ok(bg.content.includes('POTENTIAL_TROLL_MIN_EXCLUSIVE'));
  assert.ok(bg.content.includes('computePotentialTrolls'));
  assert.ok(bg.content.includes('BATCH_CLEAN_CHUNK_SIZE = 10'));
  assert.ok(bg.content.includes('safeHttpUrl'));
  assert.ok(bg.content.includes('postUrl'));
  assert.ok(bg.content.includes('commentUrl'));
  assert.ok(bg.content.includes('options.html#onboarding'));
  assert.ok(bg.content.includes('onboardingCompleted'));
  // Ensure DNR rules scope strictly to extension initiatorDomains & never use active-tab proxying
  assert.ok(bg.content.includes('initiatorDomains'));
  assert.equal(bg.content.includes('sendTabMessage'), false, 'background.js must not proxy requests through active tabs');
  assert.equal(bg.content.includes('iconClickAction'), false, 'iconClickAction workaround must be completely removed');

  // Verify content_scripts ONLY injects into web.okjike.com (never weibo.com or x.com)
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://web.okjike.com/*']);

  const contentScript = files.find((f) => f.path === 'content.js')!;
  assert.ok(contentScript.content.includes('JIKE_TOKEN_CAPTURED'));
  assert.ok(contentScript.content.includes('refreshToken'));
  assert.equal(
    contentScript.content.includes('onMessage.addListener'),
    false,
    'content.js must be passive with zero onMessage listeners so it never holds open tab IPC channels',
  );
  assert.equal(contentScript.content.includes('WEIBO_PROXY_'), false);
  assert.equal(contentScript.content.includes('X_PROXY_'), false);
  assert.equal(contentScript.content.includes('/ajax/message/myCmt'), false);

  const optionsHtml = files.find((f) => f.path === 'options.html')!;
  for (const id of [
    'page-queue',
    'page-trolls',
    'page-verify',
    'page-logs',
    'page-settings',
    'queuePaginationBar',
    'queuePageSummary',
    'queuePageSizeSelect',
    'queuePrevPageBtn',
    'queueNextPageBtn',
    'languageSelect',
    'obLangSelect',
    'providerSelect',
    'providerModelInput',
    'providerBaseUrlInput',
    'resetBaseUrlBtn',
    'providerEndpointHint',
    'enableWeibo',
    'modeWeibo',
    'enableX',
    'modeX',
    'enableJike',
    'modeJike',
    'enableThreads',
    'modeThreads',
    'autoWhitelistSelfToggle',
    'selfAccountsHint',
    'selectAllCheckbox',
    'selectUnfriendlyBtn',
    'batchDeleteBtn',
    'apiKeyInput',
    'testKeyBtn',
    'thresholdRange',
    'hostilityRange',
    'pollIntervalSelect',
    'recentWindowSelect',
    'kpiScanned',
    'kpiHandled',
    'kpiHandledSub',
    'kpiFlagged',
    'friendlyConfirmModal',
    'friendlyModalTitle',
    'friendlyModalDesc',
    'friendlyModalList',
    'friendlyModalMore',
    'friendlyModalChunkNote',
    'friendlyModalCancelBtn',
    'friendlyModalOnlyUnfriendlyBtn',
    'friendlyModalProceedAllBtn',
    'replayOnboardingBtn',
    'onboardingOverlay',
    'obStep1',
    'obStep2',
    'obStep3',
    'obStep4',
    'obEnableWeibo',
    'obModeWeibo',
    'obEnableX',
    'obModeX',
    'obEnableJike',
    'obModeJike',
    'obEnableThreads',
    'obModeThreads',
    'obProviderSelect',
    'obAiStudioLink',
    'obSkipBtn',
    'obSaveBtn',
    'obFinishBtn',
    'obAuthorLinks',
    'settingsAuthorCard',
    'settingsDebugCard',
    'debugModeToggle',
    'debugLogCountHint',
    'exportDebugLogsBtn',
    'clearDebugLogsBtn',
    'debugActionMsg',
  ]) {
    assert.ok(optionsHtml.content.includes(`id="${id}"`), `Missing element id="${id}" in options.html`);
  }
  assert.equal(
    optionsHtml.content.includes('iconClickActionSelect'),
    false,
    'iconClickActionSelect must not exist in options.html',
  );
  assert.ok(optionsHtml.content.includes('https://1q43.blog'), 'options.html must link author blog https://1q43.blog');
  assert.ok(
    optionsHtml.content.includes('https://x.com/JeffreyCalm'),
    'options.html must link author X https://x.com/JeffreyCalm',
  );
  assert.ok(optionsHtml.content.includes('@评论尸'), 'options.html must credit @评论尸');
  assert.ok(
    optionsHtml.content.includes('https://aistudio.google.com/app/api-keys'),
    'options.html must link AI Studio to https://aistudio.google.com/app/api-keys',
  );
  // Every permission declared in manifest.json must have a CWS justification
  const documentedPerms = new Set(CWS_LAUNCH_KIT.permissions.map((p) => p.permission));
  for (const perm of manifest.permissions as string[]) {
    assert.ok(documentedPerms.has(perm), `CWS_LAUNCH_KIT missing justification for permission "${perm}"`);
  }
  assert.ok(documentedPerms.has('host_permissions'));
  assert.ok(documentedPerms.has('optional_host_permissions'));
  assert.ok(CWS_LAUNCH_KIT.listing.zh.summary.length <= 132);
  assert.ok(CWS_LAUNCH_KIT.listing.en.summary.length <= 132);
  assert.ok(
    cgI18n.MESSAGES.zh.obStep4Title === '保持理性，享受讨论。',
    'Step 4 Chinese headline must be 保持理性，享受讨论。',
  );
  assert.ok(
    cgI18n.MESSAGES.zh.obGeminiTipBefore.includes('Gemini Decision') &&
      cgI18n.MESSAGES.zh.obGeminiTipBefore.includes('Decision 2') &&
      cgI18n.MESSAGES.zh.obGeminiTipBefore.includes('Decision 1') &&
      cgI18n.MESSAGES.zh.obGeminiTipAfter.includes('每个 Key 每日提供 1 万次调用额度') &&
      cgI18n.MESSAGES.zh.obGeminiTipAfter.includes('单 Key 可满足每日 2 万条评论检查'),
    'Step 3 Gemini tip must match exact Decision 2 -> Decision 1 and 20k/day quota copy',
  );
  const optionsCss = files.find((f) => f.path === 'options.css')!.content;
  assert.ok(optionsCss.includes('.link-btn {'), 'options.css must define .link-btn styles');
  assert.ok(
    /\.ob-mode-select\s*\{[^}]*width:\s*auto;/s.test(optionsCss),
    'options.css .ob-mode-select must override global select width: 100% with width: auto',
  );
  // Verify 3-card merged KPI strip (no legacy split kpiDeleted / kpiHidden)
  assert.equal(optionsHtml.content.includes('id="kpiDeleted"'), false);
  assert.equal(optionsHtml.content.includes('id="kpiHidden"'), false);
  // Verify polling interval options are 1, 5 (recommended), 10, 15 minutes
  for (const val of ['1', '5', '10', '15']) {
    assert.ok(optionsHtml.content.includes(`value="${val}"`), `Missing poll option value="${val}"`);
  }
  assert.equal(optionsHtml.content.includes('data-i18n="poll2"'), false);

  // Cross-check every getElementById reference in popup.js and options.js exists in its HTML
  for (const [htmlPath, jsPath] of [
    ['popup.html', 'popup.js'],
    ['options.html', 'options.js'],
  ]) {
    const html = files.find((f) => f.path === htmlPath)!.content;
    const js = files.find((f) => f.path === jsPath)!.content;
    const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
    const jsIds = new Set([...js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]));
    const missing = [...jsIds].filter((id) => !htmlIds.has(id));
    assert.deepEqual(missing, [], `${jsPath} references missing IDs in ${htmlPath}`);
  }
});

type MessageListener = (
  msg: Record<string, unknown>,
  sender: unknown,
  sendResponse: (res: unknown) => void,
) => boolean | void;

function bootBackgroundSandbox(
  files: ReturnType<typeof buildExtensionFiles>,
  opts: {
    fetchHandler?: (
      url: string,
      init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
    ) => Promise<{
      ok: boolean;
      status: number;
      headers?: { get?: (k: string) => string | null };
      json: () => Promise<unknown>;
      text?: () => Promise<string>;
    }>;
    cookiesHandler?: (query: { domain?: string; name?: string; url?: string }) => Array<{ name: string; value: string; domain?: string }>;
    cookiesGetHandler?: (query: { url?: string; name?: string }) => { name: string; value: string; domain?: string } | null;
    tabsQueryHandler?: (query: { url?: string | string[] }) => Array<{ id: number; active?: boolean; discarded?: boolean; windowId?: number }>;
    enableSessionStorage?: boolean;
    enableNavigatorLocks?: boolean;
    nowProvider?: () => number;
    onLockEnter?: (name: string) => void;
    onLockExit?: (name: string, durationMs: number) => void;
    onFetchStart?: (url: string) => void;
    onSleepStart?: (ms: number) => void;
    onStorageGet?: (keys: string[], bytesRead: number) => void;
    onStorageSet?: (patch: Record<string, unknown>) => void;
  } = {},
) {
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const backgroundJs = files.find((f) => f.path === 'background.js')!.content;
  const store: Record<string, unknown> = {};
  const sessionStore: Record<string, unknown> = {};
  let messageListener: MessageListener | null = null;
  let installedListener: ((details: { reason: string }) => unknown) | null = null;
  let startupListener: (() => unknown) | null = null;
  let alarmListener: ((alarm: { name: string }) => unknown) | null = null;
  const storageChangedListeners: Array<
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
  > = [];
  const alarmsStore = new Map<string, { name: string; periodInMinutes?: number; delayInMinutes?: number }>();
  const alarmHistory: Array<{ action: 'clear' | 'create'; name: string; info?: Record<string, unknown> }> = [];
  const createdTabs: Array<{ url?: string }> = [];
  const dnrRulesAdded: Array<{
    id: number;
    condition: { urlFilter?: string; initiatorDomains?: string[]; resourceTypes?: string[] };
  }> = [];

  let tabSendMessageCalls = 0;
  let fetchCalls = 0;

  const chromeMock: Record<string, unknown> = {
    i18n: { getUILanguage: () => 'en-US' },
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const k of list) {
            if (k in store) out[k] = structuredClone(store[k]);
          }
          if (opts.onStorageGet) {
            const bytesRead = Buffer.byteLength(JSON.stringify(out), 'utf8');
            opts.onStorageGet([...list], bytesRead);
          }
          return out;
        },
        set: async (patch: Record<string, unknown>) => {
          opts.onStorageSet?.(structuredClone(patch));
          const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
          for (const [k, v] of Object.entries(patch)) {
            const oldValue = k in store ? structuredClone(store[k]) : undefined;
            store[k] = structuredClone(v);
            changes[k] = { oldValue, newValue: structuredClone(store[k]) };
          }
          for (const listener of storageChangedListeners) {
            listener(changes, 'local');
          }
        },
        remove: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
          for (const k of list) {
            const oldValue = k in store ? structuredClone(store[k]) : undefined;
            delete store[k];
            changes[k] = { oldValue, newValue: undefined };
          }
          for (const listener of storageChangedListeners) {
            listener(changes, 'local');
          }
        },
      },
      onChanged: {
        addListener: (
          fn: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void,
        ) => {
          storageChangedListeners.push(fn);
        },
      },
      ...(opts.enableSessionStorage
        ? {
            session: {
              get: async (keys: string | string[]) => {
                const list = Array.isArray(keys) ? keys : [keys];
                const out: Record<string, unknown> = {};
                for (const k of list) {
                  if (k in sessionStore) out[k] = structuredClone(sessionStore[k]);
                }
                return out;
              },
              set: async (patch: Record<string, unknown>) => {
                for (const [k, v] of Object.entries(patch)) {
                  sessionStore[k] = structuredClone(v);
                }
              },
              remove: async (keys: string | string[]) => {
                const list = Array.isArray(keys) ? keys : [keys];
                for (const k of list) {
                  delete sessionStore[k];
                }
              },
            },
          }
        : {}),
    },
    cookies: {
      get: async (query: { url?: string; name?: string }) => {
        if (opts.cookiesGetHandler) return opts.cookiesGetHandler(query);
        if (query.name === 'XSRF-TOKEN') {
          return { name: 'XSRF-TOKEN', value: 'xsrf_mock_value', domain: 'weibo.com' };
        }
        return null;
      },
      getAll: async (query: { domain?: string; name?: string }) => {
        if (opts.cookiesHandler) return opts.cookiesHandler(query);
        if (query.domain === 'weibo.com' && query.name === 'SUB') {
          return [{ name: 'SUB', value: 'weibo_sub_session_cookie_value', domain: '.weibo.com' }];
        }
        if (query.domain === 'weibo.com' && query.name === 'XSRF-TOKEN') {
          return [{ name: 'XSRF-TOKEN', value: 'xsrf_mock_value', domain: 'weibo.com' }];
        }
        if (query.domain === 'weibo.com' && query.name === 'SUP') {
          return [{ name: 'SUP', value: encodeURIComponent('uid=123456&nick=DemoBlogger'), domain: '.weibo.com' }];
        }
        return [];
      },
    },
    tabs: {
      query: async (q: { url?: string | string[] }) => {
        if (opts.tabsQueryHandler) return opts.tabsQueryHandler(q);
        return [{ id: 1, active: true, discarded: false }];
      },
      sendMessage: async () => {
        tabSendMessageCalls += 1;
        return null;
      },
      create: async (tabOpts: { url?: string }) => {
        createdTabs.push(tabOpts);
        return tabOpts;
      },
      update: async () => ({}),
    },
    alarms: {
      get: async (name: string) => alarmsStore.get(name) || null,
      clear: async (name: string) => {
        alarmHistory.push({ action: 'clear', name });
        return alarmsStore.delete(name);
      },
      create: (name: string, info: { periodInMinutes?: number; delayInMinutes?: number }) => {
        alarmHistory.push({ action: 'create', name, info });
        alarmsStore.set(name, { name, ...info });
      },
      onAlarm: {
        addListener: (fn: (alarm: { name: string }) => unknown) => {
          alarmListener = fn;
        },
      },
    },
    notifications: {
      create: () => {},
    },
    declarativeNetRequest: {
      updateDynamicRules: async (arg: {
        addRules?: Array<{
          id: number;
          condition: { urlFilter?: string; initiatorDomains?: string[]; resourceTypes?: string[] };
        }>;
      }) => {
        if (Array.isArray(arg?.addRules)) {
          dnrRulesAdded.length = 0;
          dnrRulesAdded.push(...arg.addRules);
        }
      },
    },
    runtime: {
      id: 'mock_extension_id_troller_breaker',
      getURL: (p: string) => `chrome-extension://test/${p}`,
      onInstalled: {
        addListener: (fn: (details: { reason: string }) => unknown) => {
          installedListener = fn;
        },
      },
      onStartup: {
        addListener: (fn: () => unknown) => {
          startupListener = fn;
        },
      },
      onMessage: {
        addListener: (fn: MessageListener) => {
          messageListener = fn;
        },
      },
    },
  };

  const lockChains = new Map<string, Promise<unknown>>();
  const navigatorMock = opts.enableNavigatorLocks
    ? {
        userAgent: 'MockChrome/130',
        locks: {
          request: <T>(name: string, callback: () => Promise<T> | T): Promise<T> => {
            const prev = lockChains.get(name) || Promise.resolve();
            const run = async () => {
              const start = performance.now();
              opts.onLockEnter?.(name);
              try {
                return await callback();
              } finally {
                opts.onLockExit?.(name, performance.now() - start);
              }
            };
            const next = prev.then(run, run);
            lockChains.set(
              name,
              next.then(
                () => {},
                () => {},
              ),
            );
            return next;
          },
        },
      }
    : undefined;

  const DateMock = opts.nowProvider
    ? new Proxy(Date, {
        get(target, prop, receiver) {
          if (prop === 'now') return () => opts.nowProvider!();
          return Reflect.get(target, prop, receiver);
        },
      })
    : Date;

  const sandbox: Record<string, unknown> = {
    chrome: chromeMock,
    ...(navigatorMock ? { navigator: navigatorMock } : {}),
    Date: DateMock,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout: (fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
      if (typeof ms === 'number' && ms > 0) {
        opts.onSleepStart?.(ms);
      }
      return setTimeout(fn, ms, ...args);
    },
    clearTimeout,
    console,
    fetch: async (
      url: string,
      init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
    ) => {
      fetchCalls += 1;
      opts.onFetchStart?.(url);
      if (opts.fetchHandler) return opts.fetchHandler(url, init);
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    },
    importScripts: (scriptName: string) => {
      if (scriptName === 'i18n.js') {
        vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
      }
    },
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(backgroundJs, ctx, { filename: 'background.js' });

  assert.ok(messageListener, 'background.js must register chrome.runtime.onMessage listener');

  const sendMessage = (msg: Record<string, unknown>) =>
    new Promise<Record<string, unknown>>((resolve) => {
      messageListener!(msg, {}, (res) => resolve(res as Record<string, unknown>));
    });

  const triggerInstalled = async (details: { reason: string }) => {
    assert.ok(installedListener, 'background.js must register chrome.runtime.onInstalled listener');
    await installedListener!(details);
  };

  const triggerStartup = async () => {
    assert.ok(startupListener, 'background.js must register chrome.runtime.onStartup listener');
    await startupListener!();
  };

  const triggerAlarm = async (name = 'MULTI_PLATFORM_GUARD_POLL') => {
    assert.ok(alarmListener, 'background.js must register chrome.alarms.onAlarm listener');
    await alarmListener!({ name });
  };

  const triggerStorageChanged = (
    changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
    areaName = 'local',
  ) => {
    for (const listener of storageChangedListeners) {
      listener(changes, areaName);
    }
  };

  return {
    sendMessage,
    store,
    sessionStore,
    sandbox,
    createdTabs,
    dnrRulesAdded,
    alarmHistory,
    triggerInstalled,
    triggerStartup,
    triggerAlarm,
    triggerStorageChanged,
    getMetrics: () => ({ tabSendMessageCalls, fetchCalls }),
  };
}

test('background.js GET_STATE and UPDATE_SETTINGS execute end-to-end and persist API keys across providers', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, store } = bootBackgroundSandbox(files);

  const initial = await sendMessage({ type: 'GET_STATE' });
  assert.equal(initial.ok, true, `GET_STATE failed: ${String(initial.error || '')}`);
  const initialSettings = initial.settings as Record<string, unknown>;
  const initialDp = initialSettings.decisionProvider as {
    activeProvider: string;
    providers: Record<string, { baseUrl: string; model: string; apiKey: string }>;
  };
  assert.equal(initialSettings.pollIntervalMinutes, 5);
  assert.equal(initialDp.activeProvider, 'gemini');
  assert.equal(initialDp.providers.gemini.baseUrl, 'https://generativelanguage.googleapis.com/v1beta');
  assert.equal(initialDp.providers.openai.baseUrl, 'https://api.openai.com/v1');
  assert.equal(initialDp.providers.jev.baseUrl, 'https://api.typesafe.ai/v1');
  assert.equal(initialDp.providers.gemini.apiKey, '');
  assert.equal((initial.platformAuth as { weibo: boolean }).weibo, true);

  const updateRes = await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      language: 'en',
      decisionProvider: {
        activeProvider: 'openai',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: '',
          },
          openai: {
            baseUrl: 'https://my-relay.example/v1',
            model: 'gpt-6-luna',
            apiKey: 'user-local-key-999',
          },
          jev: {
            baseUrl: 'https://api.typesafe.ai/v1',
            model: 'jev-latest',
            apiKey: '',
          },
        },
      },
      apiKey: 'user-local-key-999',
    },
  });
  assert.equal(updateRes.ok, true, `UPDATE_SETTINGS failed: ${String(updateRes.error || '')}`);

  const after = await sendMessage({ type: 'GET_STATE' });
  assert.equal(after.ok, true);
  const afterSettings = after.settings as {
    language: string;
    apiKey: string;
    decisionProvider: {
      activeProvider: string;
      providers: Record<string, { baseUrl: string; model: string; apiKey: string }>;
    };
  };
  assert.equal(afterSettings.language, 'en');
  assert.equal(afterSettings.decisionProvider.activeProvider, 'openai');
  assert.equal(afterSettings.decisionProvider.providers.openai.baseUrl, 'https://my-relay.example/v1');
  assert.equal(afterSettings.decisionProvider.providers.openai.apiKey, 'user-local-key-999');
  assert.equal(afterSettings.apiKey, 'user-local-key-999');
  assert.ok(store.settings, 'Settings must be persisted into chrome.storage.local');
});

test('options.js hydrates state from background.js and saves API key via settingsForm submit', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, store } = bootBackgroundSandbox(files);
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;

  type FakeEl = {
    id: string;
    value: string;
    checked: boolean;
    disabled: boolean;
    hidden: boolean;
    textContent: string;
    innerHTML: string;
    className: string;
    style: Record<string, string>;
    dataset: Record<string, string>;
    classList: {
      add: (...c: string[]) => void;
      remove: (...c: string[]) => void;
      toggle: (c: string, force?: boolean) => void;
    };
    listeners: Record<string, Array<(ev: Record<string, unknown>) => unknown>>;
    addEventListener: (ev: string, fn: (ev: Record<string, unknown>) => unknown) => void;
    appendChild: (child: unknown) => void;
    querySelectorAll: () => FakeEl[];
    querySelector: () => FakeEl | null;
    getAttribute: (name: string) => string | null;
    setAttribute: (name: string, val: string) => void;
    attrs: Record<string, string>;
  };

  function makeEl(id = '', initialText = ''): FakeEl {
    const classes = new Set<string>();
    const el: FakeEl = {
      id,
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      textContent: initialText,
      innerHTML: '',
      className: '',
      style: {},
      dataset: {},
      attrs: {},
      listeners: {},
      classList: {
        add: (...c: string[]) => c.forEach((x) => classes.add(x)),
        remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
        toggle: (c: string, force?: boolean) => {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) classes.add(c);
          else classes.delete(c);
        },
      },
      addEventListener: (ev, fn) => {
        if (!el.listeners[ev]) el.listeners[ev] = [];
        el.listeners[ev].push(fn);
      },
      appendChild: () => {},
      querySelectorAll: () => [],
      querySelector: () => null,
      getAttribute: (name) => (name in el.attrs ? el.attrs[name] : null),
      setAttribute: (name, val) => {
        el.attrs[name] = val;
      },
    };
    return el;
  }

  // Create stub elements for every ID present in options.html
  const elements = new Map<string, FakeEl>();
  for (const m of optionsHtml.matchAll(/id="([^"]+)"/g)) {
    const id = m[1];
    elements.set(id, makeEl(id));
  }
  // Seed initial checking copy as present in options.html
  elements.get('sidebarAuthStatus')!.textContent = 'Checking platform sessions…';
  elements.get('sidebarKeyStatus')!.textContent = 'Checking local API key…';

  const catInputs = ['nitpicking', 'rhetorical_attack', 'provocation', 'insult_abuse', 'sarcasm_mockery'].map((v) => {
    const el = makeEl();
    el.value = v;
    el.checked = true;
    return el;
  });

  const documentMock = {
    title: '',
    documentElement: { lang: 'en' },
    getElementById: (id: string) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id)!;
    },
    querySelectorAll: (selector: string) => {
      if (selector === 'input[name="cat"]') return catInputs;
      if (selector === 'input[name="cat"]:checked') return catInputs.filter((c) => c.checked);
      return [];
    },
    createElement: () => makeEl(),
  };

  const optionsSandbox: Record<string, unknown> = {
    document: documentMock,
    location: { hash: '#settings' },
    navigator: { language: 'en-US' },
    URL,
    Blob: globalThis.Blob,
    setTimeout: (fn: () => void) => {
      void fn;
      return 0;
    },
    clearTimeout,
    console,
    chrome: {
      i18n: { getUILanguage: () => 'en-US' },
      permissions: {
        contains: async () => true,
        request: async () => true,
      },
      runtime: {
        sendMessage,
      },
    },
  };
  optionsSandbox.globalThis = optionsSandbox;
  const ctx = vm.createContext(optionsSandbox);
  vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
  vm.runInContext(optionsJs, ctx, { filename: 'options.js' });

  // Wait for initial refreshState(true) async chain to finish
  await new Promise((r) => setTimeout(r, 40));

  const authStatus = elements.get('sidebarAuthStatus')!.textContent;
  const keyStatus = elements.get('sidebarKeyStatus')!.textContent;
  assert.equal(authStatus.includes('Checking'), false, `sidebarAuthStatus stuck on: ${authStatus}`);
  assert.equal(keyStatus.includes('Checking'), false, `sidebarKeyStatus stuck on: ${keyStatus}`);
  assert.ok(authStatus.includes('Weibo:'), `Expected hydrated Weibo status, got: ${authStatus}`);
  assert.equal(elements.get('providerBaseUrlInput')!.value, 'https://generativelanguage.googleapis.com/v1beta');

  // Now simulate user entering a BYOK API key and clicking Save
  elements.get('apiKeyInput')!.value = 'my-local-byok-key-12345';
  const form = elements.get('settingsForm')!;
  const submitHandlers = form.listeners.submit || [];
  assert.ok(submitHandlers.length > 0, 'settingsForm must attach a submit listener');
  await submitHandlers[0]({ preventDefault: () => {} });
  await new Promise((r) => setTimeout(r, 40));

  const saveMsg = elements.get('saveStatusMsg')!.textContent;
  assert.ok(saveMsg.length > 0, 'saveStatusMsg must display saved confirmation');
  assert.ok(
    elements.get('sidebarKeyStatus')!.textContent.includes('Configured'),
    `Expected sidebarKeyStatus to update after saving key, got: ${elements.get('sidebarKeyStatus')!.textContent}`,
  );
  const persisted = store.settings as {
    apiKey: string;
    decisionProvider: { providers: { gemini: { apiKey: string } } };
  };
  assert.equal(persisted.apiKey, 'my-local-byok-key-12345');
  assert.equal(persisted.decisionProvider.providers.gemini.apiKey, 'my-local-byok-key-12345');
});

test('background.js onInstalled opens onboarding and toggles master switch based on skip vs configured provider', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, createdTabs, triggerInstalled } = bootBackgroundSandbox(files);

  await triggerInstalled({ reason: 'install' });
  assert.equal(createdTabs.length, 1);
  assert.equal(createdTabs[0].url, 'chrome-extension://test/options.html#onboarding');

  const freshState = await sendMessage({ type: 'GET_STATE' });
  assert.equal(freshState.ok, true);
  assert.equal(freshState.onboardingCompleted, false);
  assert.equal((freshState.settings as { enabled: boolean }).enabled, false);

  // Skip provider setup -> master switch stays OFF
  await sendMessage({
    type: 'UPDATE_SETTINGS',
    onboardingCompleted: true,
    settings: {
      enabled: false,
      platforms: {
        weibo: { enabled: true, mode: 'auto' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: true, mode: 'spare' },
        threads: { enabled: true, mode: 'spare' },
      },
    },
  });
  const afterSkip = await sendMessage({ type: 'GET_STATE' });
  assert.equal(afterSkip.onboardingCompleted, true);
  assert.equal((afterSkip.settings as { enabled: boolean }).enabled, false);

  // Configure provider with API key -> master switch turns ON
  await sendMessage({
    type: 'UPDATE_SETTINGS',
    onboardingCompleted: true,
    settings: {
      enabled: true,
      apiKey: 'gemini-user-local-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'gemini-user-local-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
    },
  });
  const afterConfigured = await sendMessage({ type: 'GET_STATE' });
  assert.equal(afterConfigured.onboardingCompleted, true);
  assert.equal((afterConfigured.settings as { enabled: boolean }).enabled, true);
  assert.equal((afterConfigured.settings as { apiKey: string }).apiKey, 'gemini-user-local-key');
});

test('background.js GET_POPUP_STATE is slim/non-blocking and Debug Mode exports sanitized logs with zero secret leaks', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, store, getMetrics } = bootBackgroundSandbox(files);

  // Seed 25 audit logs and a large queue + cached Jike token
  store.jikeAccessToken = 'jike-secret-token-should-never-leak';
  store.queue = Array.from({ length: 40 }, (_, i) => ({
    id: `q_${i}`,
    platform: 'weibo',
    authorName: `user_${i}`,
    text: `comment ${i}`,
    status: 'pending',
  }));
  store.logs = Array.from({ length: 25 }, (_, i) => ({
    id: `l_${i}`,
    platform: 'weibo',
    time: new Date().toISOString(),
    authorName: `user_${i}`,
    text: `log text ${i}`,
    action: 'kept',
  }));

  // 1) GET_POPUP_STATE must NOT probe background tabs or hit network fetch, and must return slim payload
  const popupRes = await sendMessage({ type: 'GET_POPUP_STATE' });
  assert.equal(popupRes.ok, true);
  assert.equal('queue' in popupRes, false, 'GET_POPUP_STATE must not transmit full queue');
  assert.equal('potentialTrolls' in popupRes, false, 'GET_POPUP_STATE must not transmit potentialTrolls');
  assert.equal((popupRes.logs as unknown[]).length, 8, 'GET_POPUP_STATE must cap logs to 8');
  assert.equal(getMetrics().tabSendMessageCalls, 0, 'GET_POPUP_STATE must never block on tabs.sendMessage');
  assert.equal(getMetrics().fetchCalls, 0, 'GET_POPUP_STATE must never block on network fetch');

  // 2) With debugMode OFF by default, debugLogs remains empty
  const offExport = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  assert.equal(offExport.ok, true);
  assert.equal(offExport.count, 0);

  // 3) Enable debugMode and store a secret-looking BYOK API key
  const secretKey = 'AI' + 'zaSyTestSecretKeyNeverExport999';
  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      apiKey: secretKey,
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: secretKey,
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
    },
  });

  // Record a popup diagnostic entry that deliberately includes sensitive fields to test redaction
  await sendMessage({
    type: 'APPEND_DEBUG_LOG',
    level: 'info',
    source: 'popup',
    event: 'popup.open',
    durationMs: 12,
    detail: {
      renderedFromCache: true,
      apiKey: secretKey,
      error: `Leaked string ${secretKey} Bearer secretToken1234567890`,
    },
  });

  const exported = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  assert.equal(exported.ok, true);
  assert.ok((exported.count as number) >= 2, 'Expected settings.updated + popup.open debug entries');

  const jsonStr = JSON.stringify(exported.report);
  assert.equal(jsonStr.includes(secretKey), false, 'Exported debug JSON must never contain raw API key');
  assert.equal(
    jsonStr.includes('jike-secret-token-should-never-leak'),
    false,
    'Exported debug JSON must never contain Jike token',
  );
  assert.equal(
    jsonStr.includes('secretToken1234567890'),
    false,
    'Exported debug JSON must redact Bearer tokens',
  );
  assert.ok(jsonStr.includes('"hasApiKey":true'), 'Exported debug JSON should report hasApiKey boolean');

  // 4) Clear debug logs resets count to 0
  const clearRes = await sendMessage({ type: 'CLEAR_DEBUG_LOGS' });
  assert.equal(clearRes.ok, true);
  const afterClear = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  assert.equal(afterClear.count, 0);
});

test('Weibo deletion uses destroyComment (no 404), handles code 100000, already-gone 20201, and clarifies 20203', async () => {
  const files = buildExtensionFiles();
  const seenRequests: Array<{ url: string; contentType: string; accept: string }> = [];
  let mode: 'numeric_code' | 'already_gone' | 'not_owner_20203' = 'numeric_code';

  const { sendMessage, store, dnrRulesAdded, getMetrics } = bootBackgroundSandbox(files, {
    fetchHandler: async (url, init) => {
      seenRequests.push({
        url,
        contentType: init?.headers?.['Content-Type'] || '',
        accept: init?.headers?.Accept || '',
      });
      if (mode === 'numeric_code') {
        if (init?.headers?.['Content-Type']?.includes('application/json')) {
          return { ok: true, status: 200, json: async () => ({ ok: 0, msg: '参数错误' }) };
        }
        return { ok: true, status: 200, json: async () => ({ code: 100000, msg: '删除成功' }) };
      }
      if (mode === 'already_gone') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: 0, error_code: 20201, msg: '评论不存在' }),
        };
      }
      return {
        ok: false,
        status: 400,
        json: async () => ({ ok: 0, error_code: 20203, msg: '不是您的评论(20203)' }),
      };
    },
  });

  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: true } });
  store.queue = [
    { id: 'c1', platform: 'weibo', authorName: 'UserA', text: 'snark 1', status: 'dry_run_flagged' },
    { id: 'c2', platform: 'weibo', authorName: 'UserB', text: 'snark 2', status: 'dry_run_flagged' },
    { id: 'c3', platform: 'weibo', authorName: 'UserC', text: 'snark 3', status: 'dry_run_flagged' },
  ];

  // Case 1: JSON fails -> form-urlencoded succeeds with numeric code 100000 on destroyComment
  mode = 'numeric_code';
  const r1 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'c1', platform: 'weibo' }],
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.deletedCount, 1);
  assert.equal(getMetrics().tabSendMessageCalls, 0, 'Must never proxy Weibo delete through active tab');
  assert.ok(seenRequests.every((r) => r.url === 'https://weibo.com/ajax/statuses/destroyComment'));
  assert.ok(seenRequests.some((r) => r.contentType.includes('application/x-www-form-urlencoded')));

  // Verify DNR rules are strictly scoped to the extension's own initiatorDomains AND only use valid Chrome DNR resourceTypes
  const validChromeDnrResourceTypes = new Set([
    'csp_report',
    'font',
    'image',
    'main_frame',
    'media',
    'object',
    'other',
    'ping',
    'script',
    'stylesheet',
    'sub_frame',
    'webbundle',
    'websocket',
    'webtransport',
    'xmlhttprequest',
  ]);
  assert.equal(dnrRulesAdded.length, 9);
  for (const rule of dnrRulesAdded) {
    assert.deepEqual(
      Array.from(rule.condition.initiatorDomains || []),
      ['mock_extension_id_troller_breaker'],
      `DNR rule ${rule.id} must scope initiatorDomains strictly to extension ID`,
    );
    assert.ok(
      Array.isArray(rule.condition.resourceTypes) && rule.condition.resourceTypes.length > 0,
      `DNR rule ${rule.id} must specify valid resourceTypes`,
    );
    for (const rt of rule.condition.resourceTypes || []) {
      assert.ok(
        validChromeDnrResourceTypes.has(rt),
        `DNR rule ${rule.id} contains invalid Chrome ResourceType: "${rt}"`,
      );
    }
  }
  const jikeRule = dnrRulesAdded.find((r) => r.id === 1003)!;
  assert.equal(jikeRule.condition.urlFilter, '||api.ruguoapp.com/');
  const threadsComRule = dnrRulesAdded.find((r) => r.id === 1004)!;
  assert.equal(threadsComRule.condition.urlFilter, '||threads.com/api/');
  const threadsNetRule = dnrRulesAdded.find((r) => r.id === 1005)!;
  assert.equal(threadsNetRule.condition.urlFilter, '||threads.net/api/');
  const threadsActComRule = dnrRulesAdded.find((r) => r.id === 1006)!;
  assert.equal(threadsActComRule.condition.urlFilter, '||threads.com/activity');
  const threadsActNetRule = dnrRulesAdded.find((r) => r.id === 1007)!;
  assert.equal(threadsActNetRule.condition.urlFilter, '||threads.net/activity');

  // Case 2: Comment already auto-deleted by Weibo (error_code 20201 / 评论不存在) -> idempotent success
  mode = 'already_gone';
  const r2 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'c2', platform: 'weibo' }],
  });
  assert.equal(r2.ok, true, 'Already-deleted Weibo comment should be treated as idempotent deleted');
  assert.equal(r2.deletedCount, 1);

  // Case 3: Weibo 20203 (不是您的评论) surfaces clear explanation and logs weibo.delete_failed
  mode = 'not_owner_20203';
  const r3 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'c3', platform: 'weibo' }],
  });
  assert.equal(r3.ok, false);
  const errs = r3.errors as string[];
  assert.ok(errs[0].includes('不是您的评论'), `Expected 20203 message, got: ${errs[0]}`);
  assert.ok(errs[0].includes('自己原博下的评论'), `Expected clear guidance for 20203, got: ${errs[0]}`);

  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string }> }).entries;
  assert.ok(entries.some((e) => e.event === 'weibo.delete_ok'));
  assert.ok(entries.some((e) => e.event === 'weibo.delete_failed'));
  assert.ok(entries.some((e) => e.event === 'action.enforce_err'));
});

test('Jike 401 refreshes expired token via stored localStorage refreshToken and rotates both tokens without leaking', async () => {
  const files = buildExtensionFiles();
  let notifCalls = 0;
  let refreshCalled = false;

  const { sendMessage, store, getMetrics } = bootBackgroundSandbox(files, {
    cookiesHandler: () => [],
    fetchHandler: async (url, init) => {
      if (url.includes('app_auth_tokens.refresh')) {
        refreshCalled = true;
        assert.equal(init?.headers?.['x-jike-refresh-token'], 'jike_localstorage_refresh_secret_123');
        return {
          ok: true,
          status: 200,
          headers: {
            get: (k) =>
              k === 'x-jike-access-token'
                ? 'jike_brand_new_access_token_999'
                : k === 'x-jike-refresh-token'
                  ? 'jike_rotated_refresh_token_888'
                  : null,
          },
          json: async () => ({ success: true }),
        };
      }
      if (url.includes('notifications/list')) {
        notifCalls += 1;
        if (init?.headers?.['x-jike-access-token'] === 'jike_stale_expired_token_111') {
          return { ok: false, status: 401, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });

  // Simulate passive content.js sending captured access + refresh tokens from web.okjike.com localStorage
  const capRes = await sendMessage({
    type: 'JIKE_TOKEN_CAPTURED',
    token: 'jike_stale_expired_token_111',
    refreshToken: 'jike_localstorage_refresh_secret_123',
  });
  assert.equal(capRes.ok, true);
  assert.equal(store.jikeRefreshToken, 'jike_localstorage_refresh_secret_123');

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: true, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const pullRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(pullRes.ok, true);
  assert.equal(getMetrics().tabSendMessageCalls, 0, 'Must never proxy Jike polling through active tab');
  assert.equal(refreshCalled, true, 'Must call app_auth_tokens.refresh on HTTP 401 using stored refreshToken');
  assert.equal(notifCalls, 2, 'Must retry notifications/list with refreshed token');
  assert.equal(store.jikeAccessToken, 'jike_brand_new_access_token_999');
  assert.equal(store.jikeRefreshToken, 'jike_rotated_refresh_token_888');
  assert.equal((pullRes.platformErrors as Record<string, string | null>).jike, null);

  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const jsonStr = JSON.stringify(debugRes.report);
  assert.ok(jsonStr.includes('jike.token_refresh'));
  assert.equal(jsonStr.includes('jike_brand_new_access_token_999'), false, 'Never leak refreshed Jike token');
  assert.equal(jsonStr.includes('jike_localstorage_refresh_secret_123'), false, 'Never leak Jike refresh token');
  assert.equal(jsonStr.includes('jike_rotated_refresh_token_888'), false, 'Never leak rotated Jike refresh token');
});

test('background.js prioritizes gemini-decision-2, auto-falls back to gemini-decision-1 on quota limit, caches cooldown, and resets on UPDATE_SETTINGS', async () => {
  const files = buildExtensionFiles();
  const calledModels: string[] = [];
  let decision2QuotaExhausted = true;

  const mockDecisionBody = (model: string) => ({
    answers: {
      is_unfriendly: { noul: 0.91, confidence: 0.9 },
      unfriendly_category: {
        choice: 'sarcasm_mockery',
        confidence: 0.88,
        probabilities: { friendly: 0.05, sarcasm_mockery: 0.88, insult_abuse: 0.07 },
      },
      hostility_level: {
        score: 2.3,
        confidence: 0.85,
        probabilities: { '0': 0.02, '1': 0.1, '2': 0.58, '3': 0.3 },
        legend: {},
      },
    },
    model,
  });

  const { sendMessage } = bootBackgroundSandbox(files, {
    fetchHandler: async (url, init) => {
      assert.ok(url.includes('/decisions'), `Expected Gemini Decisions URL, got: ${url}`);
      const payload = JSON.parse(init?.body || '{}') as { model?: string };
      const reqModel = String(payload.model || '');
      calledModels.push(reqModel);
      if (reqModel === 'gemini-decision-2' && decision2QuotaExhausted) {
        return {
          ok: false,
          status: 429,
          json: async () => ({
            error: {
              code: 429,
              status: 'RESOURCE_EXHAUSTED',
              message: 'Quota exceeded for gemini-decision-2',
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => mockDecisionBody(reqModel),
      };
    },
  });

  // Enable Gemini with default model (gemini-decision-2) + debugMode
  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      apiKey: 'local-test-key-decision',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'local-test-key-decision',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
    },
  });

  // 1) First verify hits gemini-decision-2 (429) -> automatically falls back to gemini-decision-1 (200)
  const v1 = await sendMessage({
    type: 'VERIFY_CUSTOM_COMMENT',
    platform: 'weibo',
    authorName: '路人甲',
    text: '就这水平还发长文？',
    postExcerpt: '原博',
  });
  assert.equal(v1.ok, true, `Expected fallback verify to succeed, got: ${String(v1.error || '')}`);
  assert.deepEqual(calledModels, ['gemini-decision-2', 'gemini-decision-1']);
  assert.equal((v1.decision as { model: string }).model, 'gemini-decision-1');
  assert.equal((v1.decision as { fallbackFromModel?: string }).fallbackFromModel, 'gemini-decision-2');

  // Verify Debug Mode logged ai.model_fallback
  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string }> }).entries;
  assert.ok(entries.some((e) => e.event === 'ai.model_fallback'), 'Expected ai.model_fallback debug log');

  // 2) Immediate second verify uses 15-min cooldown cache -> calls gemini-decision-1 directly (no wasted 429)
  calledModels.length = 0;
  const v2 = await sendMessage({
    type: 'VERIFY_CUSTOM_COMMENT',
    platform: 'weibo',
    authorName: '路人乙',
    text: '笑死人了',
    postExcerpt: '原博',
  });
  assert.equal(v2.ok, true);
  assert.deepEqual(calledModels, ['gemini-decision-1']);
  assert.equal((v2.decision as { model: string }).model, 'gemini-decision-1');

  // 3) TEST_API_KEY bypasses cooldown to re-probe gemini-decision-2 first
  calledModels.length = 0;
  decision2QuotaExhausted = false;
  const testKeyRes = await sendMessage({
    type: 'TEST_API_KEY',
    providerId: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-decision-2',
    apiKey: 'local-test-key-decision',
  });
  assert.equal(testKeyRes.ok, true);
  assert.deepEqual(calledModels, ['gemini-decision-2']);
  assert.equal(testKeyRes.model, 'gemini-decision-2');

  // 4) UPDATE_SETTINGS resets cooldown so normal VERIFY_COMMENT resumes gemini-decision-2 first
  calledModels.length = 0;
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: true } });
  const v3 = await sendMessage({
    type: 'VERIFY_CUSTOM_COMMENT',
    platform: 'weibo',
    authorName: '路人丙',
    text: '你懂什么呀',
    postExcerpt: '原博',
  });
  assert.equal(v3.ok, true);
  assert.deepEqual(calledModels, ['gemini-decision-2']);
  assert.equal((v3.decision as { model: string }).model, 'gemini-decision-2');
});

test('Threads session detection, SSR /activity/replies Relay extraction, and GraphQL Hide for everyone work end-to-end', async () => {
  const files = buildExtensionFiles();
  const hideRequests: Array<{ url: string; body: string; csrf: string; lsd: string }> = [];
  let hideMode: 'ok' | 'already_hidden' | 'error' = 'ok';
  const nowSec = Math.floor(Date.now() / 1000) - 120;

  const relayPayload = {
    require: [
      [
        'ScheduledServerJS',
        'handle',
        null,
        [
          {
            __bbox: {
              require: [
                [
                  'RelayPrefetchedStreamCache',
                  'next',
                  [],
                  [
                    'adp_BarcelonaActivityFeedQueryRelayPreloader_test123',
                    {
                      __bbox: {
                        complete: true,
                        result: {
                          data: {
                            xdt_text_app_activity_feed: {
                              edges: [
                                {
                                  node: {
                                    notif_name: 'text_post_app_like',
                                    args: { media_id: 'th_like_ignore', profile_id: '555', timestamp: nowSec },
                                  },
                                },
                                {
                                  node: {
                                    notif_name: 'text_post_app_reply',
                                    args: {
                                      media_id: 'th_reply_901',
                                      media_code: 'C9TestReply',
                                      containing_thread_id: 'th_root_501',
                                      parent_code: 'C9RootPost',
                                      parent_username: 'owner_threads',
                                      parent_text: '发布 v1.1.0 更新日志',
                                      profile_id: '666001',
                                      profile_name: 'sarcastic_troll',
                                      reply_text: '就这也敢发出来？笑死人了',
                                      timestamp: nowSec,
                                    },
                                  },
                                },
                              ],
                            },
                          },
                        },
                      },
                    },
                  ],
                ],
              ],
            },
          },
        ],
      ],
    ],
  };

  const mockActivityHtml = `<!doctype html><html><head></head><body>
    <script type="application/json" data-sjs>{"define":[["DTSGInitialData",[],{"token":"mock_fb_dtsg_token_123"}],["LSD",[],{"token":"mock_lsd_token_456"}],["BarcelonaSharedData",[],{"viewer":{"pk":"7770001","username":"owner_threads"}}]]}</script>
    <script type="application/json" data-sjs>${JSON.stringify(relayPayload)}</script>
    <script type="application/json">{"BarcelonaPostOverflowMenuLoggedInContent.react":{"r":["hideKey1"]},"hideKey1":{"type":"js","src":"https://static.cdninstagram.com/rsrc.php/v4/mock/hide_chunk.js"}}</script>
  </body></html>`;

  const mockHideChunkJs = `__d("BarcelonaHideReplyMutation_threadsRelayOperation",[],(function(a,b,c,d,e,f){f.exports="98765432109876543"}),null);__d("BarcelonaHideReplyMutation.threads.graphql",[],(function(){var e={argumentDefinitions:[{kind:"LocalArgument",name:"mediaID"},{kind:"LocalArgument",name:"containing_thread_id"}]};}));`;

  const { sendMessage, store, getMetrics } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      const isThreadsUrl = typeof query.url === 'string' && query.url.includes('threads.com');
      const isThreadsDomain = query.domain === 'threads.com' || query.domain === 'threads.net';
      if (isThreadsUrl || isThreadsDomain) {
        const all = [
          { name: 'sessionid', value: 'threads_sess_abc', domain: '.threads.com' },
          { name: 'csrftoken', value: 'threads_csrf_xyz', domain: '.threads.com' },
          { name: 'ds_user_id', value: '7770001', domain: '.threads.com' },
        ];
        return query.name ? all.filter((c) => c.name === query.name) : all;
      }
      return [];
    },
    fetchHandler: async (url, init) => {
      if (url.includes('/activity/replies')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => mockActivityHtml,
        };
      }
      if (url.includes('static.cdninstagram.com') && url.includes('hide_chunk.js')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => mockHideChunkJs,
        };
      }
      if (url.includes('/api/graphql')) {
        hideRequests.push({
          url,
          body: String(init?.body || ''),
          csrf: init?.headers?.['x-csrftoken'] || '',
          lsd: init?.headers?.['x-fb-lsd'] || '',
        });
        if (hideMode === 'ok') {
          return { ok: true, status: 200, json: async () => ({ data: { xdt_hide_reply: { is_hidden: true } } }) };
        }
        if (hideMode === 'already_hidden') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ errors: [{ message: 'Reply already hidden' }] }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ errors: [{ message: 'Not authorized to hide' }] }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: true, mode: 'auto' },
      },
    },
  });

  const stateRes = await sendMessage({ type: 'GET_STATE' });
  assert.equal(stateRes.ok, true);
  assert.equal((stateRes.platformAuth as Record<string, boolean>).threads, true);

  const pullRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(pullRes.ok, true);
  assert.equal(pullRes.pulledCount, 1);
  assert.equal(pullRes.newCount, 1);
  assert.equal((pullRes.platformErrors as Record<string, string | null>).threads, null);
  assert.equal(getMetrics().tabSendMessageCalls, 0);

  const queue = store.queue as Array<{ id: string; platform: string; targetId?: string; status: string }>;
  assert.equal(queue.length, 1);
  assert.equal(queue[0].id, 'th_reply_901');
  assert.equal(queue[0].platform, 'threads');
  assert.equal(queue[0].targetId, 'th_root_501');

  // Case 1: Hide for everyone via GraphQL /api/graphql succeeds
  hideMode = 'ok';
  const r1 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'th_reply_901', platform: 'threads' }],
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.hiddenCount, 1);
  assert.equal(hideRequests.length, 1);
  assert.equal(hideRequests[0].csrf, 'threads_csrf_xyz');
  assert.equal(hideRequests[0].lsd, 'mock_lsd_token_456');
  assert.ok(hideRequests[0].body.includes('doc_id=98765432109876543'));
  assert.ok(hideRequests[0].body.includes('fb_dtsg=mock_fb_dtsg_token_123'));
  assert.ok(hideRequests[0].body.includes('th_reply_901'));
  assert.ok(hideRequests[0].body.includes('th_root_501'));

  // Case 2: Already hidden -> idempotent success
  store.queue = [
    { id: 'th_reply_902', platform: 'threads', authorName: 'troll_2', text: 'snark 2', status: 'dry_run_flagged' },
    { id: 'th_reply_903', platform: 'threads', authorName: 'troll_3', text: 'snark 3', status: 'dry_run_flagged' },
  ];
  hideMode = 'already_hidden';
  const r2 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'th_reply_902', platform: 'threads' }],
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.hiddenCount, 1);

  // Case 3: Unauthorized error surfaces clear failure & logs threads.hide_failed
  hideMode = 'error';
  const r3 = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [{ id: 'th_reply_903', platform: 'threads' }],
  });
  assert.equal(r3.ok, false);
  const errs = r3.errors as string[];
  assert.ok(errs[0].includes('Hide for everyone'));

  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string }> }).entries;
  assert.ok(entries.some((e) => e.event === 'threads.session_check'));
  assert.ok(entries.some((e) => e.event === 'threads.fetch_trace'));
  assert.ok(entries.some((e) => e.event === 'threads.hide_ok'));
  assert.ok(entries.some((e) => e.event === 'threads.hide_failed'));
  const debugJson = JSON.stringify(debugRes.report);
  assert.equal(debugJson.includes('threads_sess_abc'), false, 'Debug log must never leak Threads sessionid');
  assert.equal(debugJson.includes('threads_csrf_xyz'), false, 'Debug log must never leak Threads csrftoken');
  assert.equal(debugJson.includes('mock_fb_dtsg_token_123'), false, 'Debug log must never leak fb_dtsg');
});

test('Threads ActivityFeedV2 notifications (text_fragments / inline_post / actor) extracts replies and logs PII-free schema when empty', async () => {
  const files = buildExtensionFiles();
  const nowSec = Math.floor(Date.now() / 1000) - 60;
  let scenario: 'v2_replies' | 'unknown_empty' = 'v2_replies';

  const makeHtml = (notificationsObj: unknown) => {
    const relayPayload = {
      require: [
        [
          'ScheduledServerJS',
          'handle',
          null,
          [
            {
              __bbox: {
                require: [
                  [
                    'RelayPrefetchedStreamCache',
                    'next',
                    [],
                    [
                      'adp_BarcelonaActivityFeedV2StoryListContainerQueryRelayPreloader_6b24cf24',
                      {
                        __bbox: {
                          complete: true,
                          result: {
                            data: {
                              notifications: notificationsObj,
                            },
                          },
                        },
                      },
                    ],
                  ],
                ],
              },
            },
          ],
        ],
      ],
    };
    return `<!doctype html><html><body>
      <script type="application/json" data-sjs>{"define":[["DTSGInitialData",[],{"token":"dtsg_v2"}],["LSD",[],{"token":"lsd_v2"}]]}</script>
      <script type="application/json" data-sjs>${JSON.stringify(relayPayload)}</script>
    </body></html>`;
  };

  const v2Notifications = {
    edges: [
      {
        node: {
          __typename: 'XDTActivityFeedStory',
          story_type: 1582,
          notification_id: 'notif_v2_888',
          created_time: nowSec,
          destination_url: '/@real_replier/post/D9ReplyCode',
          actor: { pk: '888001', username: 'real_replier' },
          inline_post: {
            pk: '352999111222',
            code: 'D9ReplyCode',
            text_post_app_info: {
              text_fragments: {
                fragments: [
                  { fragment_type: 'PLAINTEXT', plaintext: '你这观点完全站不住脚吧' },
                ],
              },
            },
          },
        },
      },
      {
        node: {
          __typename: 'XDTActivityFeedStory',
          story_type: 60,
          notification_id: 'notif_like_ignored',
          created_time: nowSec,
          context: { text: 'someone liked your thread' },
          actor: { pk: '888002', username: 'liker_user' },
        },
      },
    ],
  };

  const unknownNotifications = {
    edges: [
      {
        node: {
          mystery_field: 'PRIVATE_USER_TEXT_MUST_NOT_LEAK',
          mystery_user: 'secret_handle_xyz',
          nested_meta: { count: 42 },
        },
      },
    ],
  };

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      const isThreads =
        (typeof query.url === 'string' && query.url.includes('threads.com')) ||
        query.domain === 'threads.com';
      if (!isThreads) return [];
      const all = [
        { name: 'sessionid', value: 'threads_v2_sess', domain: '.threads.com' },
        { name: 'csrftoken', value: 'threads_v2_csrf', domain: '.threads.com' },
        { name: 'ds_user_id', value: '7770001', domain: '.threads.com' },
      ];
      return query.name ? all.filter((c) => c.name === query.name) : all;
    },
    fetchHandler: async (url) => {
      if (url.includes('/activity/replies')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => makeHtml(scenario === 'v2_replies' ? v2Notifications : unknownNotifications),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: true, mode: 'auto' },
      },
    },
  });

  // 1) V2 GraphQL notifications with text_fragments & numeric story_type extracts cleanly
  scenario = 'v2_replies';
  const r1 = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(r1.ok, true);
  assert.equal(r1.pulledCount, 1);
  const queue = store.queue as Array<{ id: string; authorName: string; text: string; commentUrl: string }>;
  assert.equal(queue[0].id, '352999111222');
  assert.equal(queue[0].authorName, 'real_replier');
  assert.equal(queue[0].text, '你这观点完全站不住脚吧');
  assert.equal(queue[0].commentUrl, 'https://www.threads.com/@real_replier/post/D9ReplyCode');

  // 2) Unknown schema emits PII-free notificationsShape (keys + types only, zero raw text/usernames)
  scenario = 'unknown_empty';
  const r2 = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(r2.ok, true);
  assert.equal(r2.pulledCount, 0);
  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const debugJson = JSON.stringify(debugRes.report);
  assert.ok(debugJson.includes('"notificationsShape"'), 'Empty Threads trace must include notificationsShape');
  assert.ok(debugJson.includes('"mystery_field"'), 'notificationsShape must include structural key names');
  assert.equal(
    debugJson.includes('PRIVATE_USER_TEXT_MUST_NOT_LEAK'),
    false,
    'notificationsShape must NEVER leak raw string values',
  );
  assert.equal(
    debugJson.includes('secret_handle_xyz'),
    false,
    'notificationsShape must NEVER leak usernames',
  );
});

test('Threads ActivityFeedV2 story node uses body/ufi_media (not subtitle original post), sender_users, replaces stale broken queue items, and logs untruncated PII-free storyNodeShape', async () => {
  const files = buildExtensionFiles();
  const nowSec = Math.floor(Date.now() / 1000) - 90;
  const nowIso = new Date(nowSec * 1000).toISOString();

  const relayPayload = {
    require: [
      [
        'ScheduledServerJS',
        'handle',
        null,
        [
          {
            __bbox: {
              require: [
                [
                  'RelayPrefetchedStreamCache',
                  'next',
                  [],
                  [
                    'adp_BarcelonaActivityFeedV2StoryListContainerQueryRelayPreloader_real',
                    {
                      __bbox: {
                        complete: true,
                        result: {
                          data: {
                            notifications: {
                              edges: [
                                { cursor: null, node: { __typename: 'XDTActivityBucket', bucket_type: 'TODAY' } },
                                {
                                  cursor: 'cursor_123',
                                  node: {
                                    __typename: 'XDTActivityFeedStory',
                                    pk: 'story_notification_pk_that_is_41_chars_xx',
                                    notif_name: 'barcelona_reply',
                                    story_type: 1582,
                                    timestamp: nowSec,
                                    title: { text: 'commenter_bob' },
                                    subtitle: { text: '这是我自己的原帖，绝对不能被当成评论正文！' },
                                    body: { text: '评论者的真实回复：写得太敷衍了吧' },
                                    destination: 'https://www.threads.com/@commenter_bob/post/DRealReply1',
                                    sender_users: [
                                      { pk: '99887766', username: 'commenter_bob', full_name: 'Bob' },
                                    ],
                                    ufi_media: {
                                      pk: '358877665544332211',
                                      code: 'DRealReply1',
                                      user: { pk: '99887766', username: 'commenter_bob' },
                                    },
                                  },
                                },
                              ],
                              page_info: { end_cursor: 'end', has_next_page: false },
                            },
                          },
                        },
                      },
                    },
                  ],
                ],
              ],
            },
          },
        ],
      ],
    ],
  };

  const html = `<!doctype html><html><body>
    <script type="application/json" data-sjs>{"define":[["DTSGInitialData",[],{"token":"dtsg_real"}],["LSD",[],{"token":"lsd_real"}]]}</script>
    <script type="application/json" data-sjs>${JSON.stringify(relayPayload)}</script>
  </body></html>`;

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      const isThreads =
        (typeof query.url === 'string' && query.url.includes('threads.com')) ||
        query.domain === 'threads.com';
      if (!isThreads) return [];
      const all = [
        { name: 'sessionid', value: 'threads_real_sess', domain: '.threads.com' },
        { name: 'csrftoken', value: 'threads_real_csrf', domain: '.threads.com' },
        { name: 'ds_user_id', value: '11223344', domain: '.threads.com' },
      ];
      return query.name ? all.filter((c) => c.name === query.name) : all;
    },
    fetchHandler: async (url) => {
      if (url.includes('/activity/replies')) {
        return { ok: true, status: 200, json: async () => ({}), text: async () => html };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  // Seed a stale broken Threads item from the old parser (authorName='Threads 用户', no URLs, same timestamp)
  store.queue = [
    {
      id: 'story_notification_pk_that_is_41_chars_xx',
      platform: 'threads',
      authorName: 'Threads 用户',
      authorUid: '',
      text: '这是我自己的原帖，绝对不能被当成评论正文！',
      postExcerpt: '（Threads 原帖）',
      postUrl: '',
      commentUrl: '',
      targetId: '',
      createdAt: nowIso,
      status: 'kept',
    },
  ];
  store.seenIds = ['threads:story_notification_pk_that_is_41_chars_xx'];

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: true, mode: 'auto' },
      },
    },
  });

  const res = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(res.ok, true);
  assert.equal(res.pulledCount, 1);

  const queue = store.queue as Array<{
    id: string;
    authorName: string;
    authorUid: string;
    text: string;
    postExcerpt: string;
    commentUrl: string;
  }>;
  assert.equal(queue.length, 1, 'Stale malformed Threads item should be replaced rather than duplicated');
  assert.equal(queue[0].id, '358877665544332211');
  assert.equal(queue[0].authorName, 'commenter_bob');
  assert.equal(queue[0].authorUid, '99887766');
  assert.equal(queue[0].text, '评论者的真实回复：写得太敷衍了吧');
  assert.ok(queue[0].postExcerpt.includes('这是我自己的原帖'));
  assert.equal(queue[0].commentUrl, 'https://www.threads.com/@commenter_bob/post/DRealReply1');

  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string; detail?: Record<string, unknown> }> }).entries;
  const trace = entries.find((e) => e.event === 'threads.fetch_trace');
  assert.ok(trace && trace.detail && trace.detail.storyNodeShape, 'Trace must include untruncated storyNodeShape');
  const shapeJson = JSON.stringify(trace.detail.storyNodeShape);
  assert.equal(shapeJson.includes('[TRUNCATED]'), false, 'storyNodeShape must not be truncated by sanitizeDebugValue');
  assert.equal(shapeJson.includes('这是我自己的原帖'), false, 'storyNodeShape must never leak original post text');
  assert.equal(shapeJson.includes('评论者的真实回复'), false, 'storyNodeShape must never leak reply text');
  assert.equal(shapeJson.includes('commenter_bob'), false, 'storyNodeShape must never leak usernames');
  assert.ok(shapeJson.includes('url(https://www.threads.com/@*/post/*)'), 'destination should be masked to URL pattern');
});

test('auto-scan processes previously queued pending comments across alarms and RUN_NOW even when newCount is 0, and preserves alarm countdown on unrelated edits', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();
  const mockWeiboComments = Array.from({ length: 23 }, (_, idx) => ({
    idstr: `wb_pending_${idx + 1}`,
    text_raw: `测试评论内容 #${idx + 1}`,
    created_at: nowIso,
    user: { idstr: `u_${idx + 1}`, screen_name: `Commenter_${idx + 1}` },
    status: { idstr: 'post_root_1', mblogid: 'MRoot1', text_raw: '博主原博正文' },
  }));

  let geminiCalls = 0;
  const { sendMessage, store, alarmHistory, triggerAlarm } = bootBackgroundSandbox(files, {
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        return { ok: true, status: 200, json: async () => ({ ok: 1, data: { comments: mockWeiboComments } }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.12, confidence: 0.92 },
              unfriendly_category: {
                choice: 'friendly',
                confidence: 0.9,
                probabilities: { friendly: 0.9, nitpicking: 0.1 },
              },
              hostility_level: {
                score: 0.1,
                confidence: 0.9,
                probabilities: { '0': 0.9, '1': 0.1 },
              },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  // Enable only Weibo + Gemini key + debugMode
  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      debugMode: true,
      pollIntervalMinutes: 5,
      apiKey: 'test-local-gemini-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'test-local-gemini-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  // Unrelated setting edit (same pollIntervalMinutes) must NOT clear/reset the existing alarm
  const alarmCountBefore = alarmHistory.length;
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { language: 'zh' } });
  assert.equal(alarmHistory.length, alarmCountBefore, 'Unrelated settings edit must not reset existing alarm');

  // Step 1: Pull comments with autoScan: false (reproduces user debug log: 23 pending items, seenIds=0)
  const pullRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(pullRes.ok, true);
  assert.equal(pullRes.pulledCount, 23);
  assert.equal(pullRes.scannedCount, 0);
  assert.equal(geminiCalls, 0);
  assert.equal((store.queue as Array<{ status: string }>).filter((q) => q.status === 'pending').length, 23);

  // Step 2: Scheduled alarm fires while platform returns the EXACT same 23 comments (newCount = 0)
  await triggerAlarm();
  // Wait for async alarm handler to finish
  for (let i = 0; i < 40; i += 1) {
    const q = (store.queue as Array<{ status: string }>) || [];
    if (q.filter((item) => item.status === 'kept').length >= 20) break;
    await new Promise((r) => setTimeout(r, 15));
  }
  const afterAlarm1 = store.queue as Array<{ status: string }>;
  assert.equal(
    afterAlarm1.filter((q) => q.status === 'kept').length,
    20,
    'Alarm auto-scan must scan up to 20 previously pending queue items even when newCount is 0',
  );
  assert.equal(afterAlarm1.filter((q) => q.status === 'pending').length, 3);
  assert.equal((store.stats as { scanned: number }).scanned, 20);

  // Step 3: RUN_NOW picks up the remaining 3 pending comments (never stranded!)
  const runNowRes = await sendMessage({ type: 'RUN_NOW' });
  assert.equal(runNowRes.ok, true);
  assert.equal(runNowRes.newCount, 0);
  assert.equal(runNowRes.scannedCount, 3);
  const afterRunNow = store.queue as Array<{ status: string }>;
  assert.equal(afterRunNow.filter((q) => q.status === 'pending').length, 0);
  assert.equal(afterRunNow.filter((q) => q.status === 'kept').length, 23);
  assert.equal((store.stats as { scanned: number }).scanned, 23);

  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string }> }).entries;
  assert.ok(entries.some((e) => e.event === 'poll.scan_start'));
  assert.ok(entries.some((e) => e.event === 'poll.scan_done'));

  // Step 4: Turning master switch OFF then ON with API key schedules an immediate runSoon alarm
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { enabled: false } });
  const beforeTurnOn = alarmHistory.length;
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { enabled: true } });
  const addedAlarms = alarmHistory.slice(beforeTurnOn);
  const createdSoon = addedAlarms.find((e) => e.action === 'create');
  assert.ok(createdSoon && createdSoon.info?.delayInMinutes === 0.1, 'Enabling guard with API key must schedule runSoon alarm');
});

test('X multi-source reply fetcher merges paginated mentions + all notifications, live search, and own-tweet conversations with GraphQL fallback & x.fetch_trace', async () => {
  const files = buildExtensionFiles();
  const nowStr = new Date().toUTCString();
  const oldStr = new Date(Date.now() - 48 * 3600 * 1000).toUTCString();
  const rootTweetId = '2134893768423944317';

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain !== 'x.com') return [];
      if (query.name === 'auth_token') return [{ name: 'auth_token', value: 'x_auth_token_mock_123456', domain: '.x.com' }];
      if (query.name === 'ct0') return [{ name: 'ct0', value: 'x_ct0_csrf_mock', domain: '.x.com' }];
      if (query.name === 'twid') return [{ name: 'twid', value: encodeURIComponent('u=999001'), domain: '.x.com' }];
      return [];
    },
    fetchHandler: async (url) => {
      // 1) mentions.json page 1 -> 1 reply + Bottom cursor; page 2 -> 1 more reply
      if (url.includes('/i/api/2/notifications/mentions.json')) {
        if (url.includes('cursor=MENTION_P2')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              globalObjects: {
                users: { '2002': { id_str: '2002', screen_name: 'mention_user2', name: 'Mention Two' } },
                tweets: {
                  r_mention_page2: {
                    id_str: 'r_mention_page2',
                    full_text: '@JeffreyCalm 第二页的提及回复',
                    created_at: nowStr,
                    user_id_str: '2002',
                    in_reply_to_status_id_str: rootTweetId,
                    in_reply_to_user_id_str: '999001',
                    in_reply_to_screen_name: 'JeffreyCalm',
                    conversation_id_str: rootTweetId,
                  },
                },
              },
              timeline: { instructions: [] },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            globalObjects: {
              users: {
                '999001': { id_str: '999001', screen_name: 'JeffreyCalm', name: 'Jeffrey' },
                '2001': { id_str: '2001', screen_name: 'mention_user1', name: 'Mention One' },
              },
              tweets: {
                r_mention_1: {
                  id_str: 'r_mention_1',
                  full_text: '@JeffreyCalm 第一页的提及回复',
                  created_at: nowStr,
                  user_id_str: '2001',
                  in_reply_to_status_id_str: rootTweetId,
                  in_reply_to_user_id_str: '999001',
                  in_reply_to_screen_name: 'JeffreyCalm',
                  conversation_id_str: rootTweetId,
                },
              },
            },
            timeline: {
              instructions: [
                {
                  addEntries: {
                    entries: [
                      {
                        entryId: 'cursor-bottom-1',
                        content: { operation: { cursor: { cursorType: 'Bottom', value: 'MENTION_P2' } } },
                      },
                    ],
                  },
                },
              ],
            },
          }),
        };
      }

      // 2) all.json -> another reply NOT present in mentions.json
      if (url.includes('/i/api/2/notifications/all.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            globalObjects: {
              users: { '2003': { id_str: '2003', screen_name: 'all_tab_user', name: 'All Tab User' } },
              tweets: {
                r_all_1: {
                  id_str: 'r_all_1',
                  full_text: '@JeffreyCalm 只在全部通知里出现的回复',
                  created_at: nowStr,
                  user_id_str: '2003',
                  in_reply_to_status_id_str: rootTweetId,
                  in_reply_to_user_id_str: '999001',
                  in_reply_to_screen_name: 'JeffreyCalm',
                  conversation_id_str: rootTweetId,
                },
              },
            },
            timeline: { instructions: [] },
          }),
        };
      }

      // 3) search/adaptive.json -> quality-filtered reply to:JeffreyCalm
      if (url.includes('/i/api/2/search/adaptive.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            globalObjects: {
              users: { '2004': { id_str: '2004', screen_name: 'search_user', name: 'Search User' } },
              tweets: {
                r_search_1: {
                  id_str: 'r_search_1',
                  full_text: '@JeffreyCalm 被通知质量过滤掉但搜索能抓到的回复',
                  created_at: nowStr,
                  user_id_str: '2004',
                  in_reply_to_status_id_str: rootTweetId,
                  in_reply_to_user_id_str: '999001',
                  in_reply_to_screen_name: 'JeffreyCalm',
                  conversation_id_str: rootTweetId,
                },
              },
            },
            timeline: { instructions: [] },
          }),
        };
      }

      // 4) REST profile & conversation return 404 -> forces dynamic GraphQL discovery fallback!
      if (url.includes('/i/api/2/timeline/profile/') || url.includes('/i/api/2/timeline/conversation/')) {
        return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
      }

      // 5) Dynamic GraphQL discovery via x.com/home + abs.twimg.com main bundle
      if (url === 'https://x.com/home') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            '<html><script src="https://abs.twimg.com/responsive-web/client-web/main.abc12345.js"></script></html>',
        };
      }
      if (url === 'https://abs.twimg.com/responsive-web/client-web/main.abc12345.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            'e.exports={queryId:"QID_USER_TWEETS_1",operationName:"UserTweets",metadata:{featureSwitches:["rweb_video_screen_enabled"]}};e.exports={queryId:"QID_TWEET_DETAIL_1",operationName:"TweetDetail",metadata:{featureSwitches:["rweb_video_screen_enabled"],fieldToggles:["withArticleRichContentState"]}};',
        };
      }

      // 6) GraphQL UserTweets -> returns root tweet 2134893768423944317
      if (url.includes('/i/api/graphql/QID_USER_TWEETS_1/UserTweets')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              user: {
                result: {
                  timeline_v2: {
                    timeline: {
                      instructions: [
                        {
                          entries: [
                            {
                              content: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: rootTweetId,
                                      core: {
                                        user_results: {
                                          result: {
                                            rest_id: '999001',
                                            core: { screen_name: 'JeffreyCalm', name: 'Jeffrey' },
                                          },
                                        },
                                      },
                                      legacy: {
                                        id_str: rootTweetId,
                                        full_text: '这是博主发布的原推文 2134893768423944317',
                                        created_at: nowStr,
                                        user_id_str: '999001',
                                        conversation_id_str: rootTweetId,
                                        reply_count: 12,
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          ],
                        },
                      ],
                    },
                  },
                },
              },
            },
          }),
        };
      }

      // 7) GraphQL TweetDetail (Recency) -> direct reply with note_tweet, nested reply, ShowMoreThreadsPrompt spam-folded reply, plus self & old replies
      if (url.includes('/i/api/graphql/QID_TWEET_DETAIL_1/TweetDetail')) {
        assert.ok(url.includes('Recency'), 'TweetDetail must request rankingMode=Recency');
        if (url.includes('SPAM_CURSOR_1')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: {
                threaded_conversation_with_injections_v2: {
                  instructions: [
                    {
                      entries: [
                        {
                          content: {
                            itemContent: {
                              tweet_results: {
                                result: {
                                  __typename: 'TweetWithVisibilityResults',
                                  tweet: {
                                    rest_id: 'r_conv_spam_folded',
                                    core: {
                                      user_results: {
                                        result: {
                                          rest_id: '2007',
                                          core: { screen_name: 'folded_troll', name: 'Folded Troll' },
                                        },
                                      },
                                    },
                                    legacy: {
                                      id_str: 'r_conv_spam_folded',
                                      full_text: '@JeffreyCalm 被折叠在更多回复里的杠精评论',
                                      created_at: nowStr,
                                      user_id_str: '2007',
                                      in_reply_to_status_id_str: rootTweetId,
                                      in_reply_to_user_id_str: '999001',
                                      in_reply_to_screen_name: 'JeffreyCalm',
                                      conversation_id_str: rootTweetId,
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      ],
                    },
                  ],
                },
              },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              threaded_conversation_with_injections_v2: {
                instructions: [
                  {
                    entries: [
                      {
                        content: {
                          items: [
                            {
                              item: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: 'r_conv_direct',
                                      core: {
                                        user_results: {
                                          result: {
                                            rest_id: '2005',
                                            core: { screen_name: 'long_replier', name: 'Long Replier' },
                                          },
                                        },
                                      },
                                      note_tweet: {
                                        note_tweet_results: {
                                          result: {
                                            text: '@JeffreyCalm 这是一条超过 280 字的完整长回复正文（通过 note_tweet 拉取，绝不截断）',
                                          },
                                        },
                                      },
                                      legacy: {
                                        id_str: 'r_conv_direct',
                                        full_text: '@JeffreyCalm 截断版...',
                                        created_at: nowStr,
                                        user_id_str: '2005',
                                        in_reply_to_status_id_str: rootTweetId,
                                        in_reply_to_user_id_str: '999001',
                                        in_reply_to_screen_name: 'JeffreyCalm',
                                        conversation_id_str: rootTweetId,
                                      },
                                    },
                                  },
                                },
                              },
                            },
                            {
                              item: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: 'r_conv_nested',
                                      core: {
                                        user_results: {
                                          result: {
                                            rest_id: '2006',
                                            legacy: { screen_name: 'nested_replier', name: 'Nested' },
                                          },
                                        },
                                      },
                                      legacy: {
                                        id_str: 'r_conv_nested',
                                        full_text: '@long_replier 在原推评论区里的楼中楼回复',
                                        created_at: nowStr,
                                        user_id_str: '2006',
                                        in_reply_to_status_id_str: 'r_conv_direct',
                                        in_reply_to_user_id_str: '2005',
                                        in_reply_to_screen_name: 'long_replier',
                                        conversation_id_str: rootTweetId,
                                      },
                                    },
                                  },
                                },
                              },
                            },
                            {
                              item: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: 'r_self_reply_skip',
                                      legacy: {
                                        id_str: 'r_self_reply_skip',
                                        full_text: '博主自己的回复应当跳过',
                                        created_at: nowStr,
                                        user_id_str: '999001',
                                        in_reply_to_status_id_str: rootTweetId,
                                        conversation_id_str: rootTweetId,
                                      },
                                    },
                                  },
                                },
                              },
                            },
                            {
                              item: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: 'r_old_reply_skip',
                                      legacy: {
                                        id_str: 'r_old_reply_skip',
                                        full_text: '48小时前的旧回复应当跳过',
                                        created_at: oldStr,
                                        user_id_str: '2008',
                                        in_reply_to_status_id_str: rootTweetId,
                                        conversation_id_str: rootTweetId,
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          ],
                        },
                      },
                      {
                        content: {
                          itemContent: {
                            cursorType: 'ShowMoreThreadsPrompt',
                            value: 'SPAM_CURSOR_1',
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            },
          }),
        };
      }

      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      recentWindowHours: 24,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: true, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const res = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(res.ok, true);
  assert.equal(res.pulledCount, 7, 'Expected all 7 distinct replies across mentions(2p), all, search, and TweetDetail(2p)');

  const queue = store.queue as Array<{
    id: string;
    authorName: string;
    text: string;
    postUrl: string;
    commentUrl: string;
  }>;
  const byId = new Map(queue.map((item) => [item.id, item]));
  for (const expectedId of [
    'r_mention_1',
    'r_mention_page2',
    'r_all_1',
    'r_search_1',
    'r_conv_direct',
    'r_conv_nested',
    'r_conv_spam_folded',
  ]) {
    assert.ok(byId.has(expectedId), `Missing expected X reply ${expectedId}`);
  }
  assert.equal(byId.has('r_self_reply_skip'), false);
  assert.equal(byId.has('r_old_reply_skip'), false);

  // Verify 2025/2026 core.screen_name + note_tweet + root postUrl for nested replies
  assert.equal(byId.get('r_conv_direct')!.authorName, 'long_replier');
  assert.ok(byId.get('r_conv_direct')!.text.includes('note_tweet'));
  assert.equal(byId.get('r_conv_nested')!.postUrl, `https://x.com/JeffreyCalm/status/${rootTweetId}`);
  assert.equal(byId.get('r_conv_spam_folded')!.authorName, 'folded_troll');

  // Verify privacy-safe x.fetch_trace logged with zero tweet content leaked
  const debugRes = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  const entries = (debugRes.report as { entries: Array<{ event: string; detail?: Record<string, unknown> }> }).entries;
  const xTrace = entries.find((e) => e.event === 'x.fetch_trace');
  assert.ok(xTrace && xTrace.detail, 'x.fetch_trace must be logged');
  assert.equal(xTrace.detail.extractedCount, 7);
  const traceStr = JSON.stringify(xTrace.detail);
  assert.equal(traceStr.includes('被折叠在更多回复里'), false, 'x.fetch_trace must never leak tweet text');
  assert.equal(traceStr.includes('folded_troll'), false, 'x.fetch_trace must never leak commenter handles');
});

test('background.js discovers modern x-web Relay GraphQL ops, parses details/reply_to_results tweet shapes, persists cache, and skips dead REST on subsequent polls', async () => {
  const nowMs = Date.now() - 20 * 60 * 1000;
  const nowStr = new Date(nowMs).toUTCString();
  const rootTweetId = '2136276882635272293';
  const fetchCounts = new Map<string, number>();
  const bump = (key: string) => fetchCounts.set(key, (fetchCounts.get(key) || 0) + 1);

  const files = buildExtensionFiles();
  const { sendMessage, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain !== 'x.com') return [];
      if (query.name === 'auth_token') return [{ name: 'auth_token', value: 'x-auth-token-relay', domain: '.x.com' }];
      if (query.name === 'ct0') return [{ name: 'ct0', value: 'x-ct0-token-relay', domain: '.x.com' }];
      if (query.name === 'twid') return [{ name: 'twid', value: 'u%3D1339413625270796289', domain: '.x.com' }];
      return [];
    },
    fetchHandler: async (url) => {
      // 1) REST notifications/mentions.json returns 1 fresh reply + 10-day-old parent tweet + Bottom cursor -> page 2
      if (url.includes('/i/api/2/notifications/mentions.json')) {
        if (url.includes('cursor=MENTIONS_NEXT_2')) {
          bump('mentions_p2');
          return {
            ok: true,
            status: 200,
            json: async () => ({
              globalObjects: {
                users: { '3002': { id_str: '3002', screen_name: 'page2_user', name: 'Page 2 User' } },
                tweets: {
                  r_rest_page2: {
                    id_str: 'r_rest_page2',
                    full_text: '@JeffreyCalm 第二页拉取到的新回复（不应被老原帖截断）',
                    created_at: nowStr,
                    user_id_str: '3002',
                    in_reply_to_status_id_str: '2100000000000000001',
                    in_reply_to_user_id_str: '1339413625270796289',
                    in_reply_to_screen_name: 'JeffreyCalm',
                    conversation_id_str: '2100000000000000001',
                  },
                },
              },
              timeline: { instructions: [] },
            }),
          };
        }
        bump('mentions_p1');
        const tenDaysAgoStr = new Date(Date.now() - 10 * 24 * 3600 * 1000).toUTCString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            globalObjects: {
              users: {
                '1339413625270796289': { id_str: '1339413625270796289', screen_name: 'JeffreyCalm', name: 'Jeffrey.W' },
                '3001': { id_str: '3001', screen_name: 'recent_replier', name: 'Recent Replier' },
              },
              tweets: {
                // 10-day-old parent tweet referenced by the fresh reply — must NOT stop pagination on page 1!
                '2100000000000000001': {
                  id_str: '2100000000000000001',
                  full_text: '十天前的老原帖',
                  created_at: tenDaysAgoStr,
                  user_id_str: '1339413625270796289',
                  conversation_id_str: '2100000000000000001',
                },
                r_rest_page1: {
                  id_str: 'r_rest_page1',
                  full_text: '@JeffreyCalm 刚刚回复了你十天前的帖子',
                  created_at: nowStr,
                  user_id_str: '3001',
                  in_reply_to_status_id_str: '2100000000000000001',
                  in_reply_to_user_id_str: '1339413625270796289',
                  in_reply_to_screen_name: 'JeffreyCalm',
                  conversation_id_str: '2100000000000000001',
                },
              },
            },
            timeline: {
              instructions: [
                {
                  addEntries: {
                    entries: [
                      { content: { item: { content: { tweet: { id: 'r_rest_page1' } } } } },
                      { content: { operation: { cursor: { cursorType: 'Bottom', value: 'MENTIONS_NEXT_2' } } } },
                    ],
                  },
                },
              ],
            },
          }),
        };
      }

      if (url.includes('/i/api/2/notifications/all.json')) {
        return { ok: true, status: 200, json: async () => ({ globalObjects: { users: {}, tweets: {} }, timeline: { instructions: [] } }) };
      }

      // 2) Deprecated REST search/profile/conversation return 200 with empty object (just like live 2026 X!)
      if (
        url.includes('/i/api/2/search/adaptive.json') ||
        url.includes('/i/api/2/timeline/profile/') ||
        url.includes('/i/api/2/timeline/conversation/')
      ) {
        bump('dead_rest');
        return { ok: true, status: 200, json: async () => ({}) };
      }

      // 3) Modern x-web HTML + entry-client + startup-dynamic + route chunks
      if (url === 'https://x.com/home') {
        bump('x_home');
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            '<html><script type="module" src="https://abs.twimg.com/x-web/x-web/entry-client-aaa111.js"></script></html>',
        };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/entry-client-aaa111.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => 'import "./assets/startup-dynamic-bbb222.js";',
        };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/startup-dynamic-bbb222.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            'FA=()=>R(()=>import(`./search_loader.js`)),LA=j(`/search`)({});JN=()=>R(()=>import(`./profile_loader.js`)),XN=j(`/$username/_profile/`)({});',
        };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/search_loader.js') {
        return { ok: true, status: 200, json: async () => ({}), text: async () => 'import{q}from"./search_query.js";' };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/search_query.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            'var q={params:{id:`QID_SEARCH_RELAY`,metadata:{},name:`SearchByRawQuery`,operationKind:`query`,text:null,providedVariables:{__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider:E,__relay_internal__pv__brandpartnerlabelenabledrelayprovider:f}}};',
        };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/profile_loader.js') {
        return { ok: true, status: 200, json: async () => ({}), text: async () => 'import{u}from"./profile_query.js";' };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/profile_query.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            'var u={params:{id:`QID_PROFILE_RELAY`,metadata:{},name:`UserOriginalsTimeline`,operationKind:`query`,text:null,providedVariables:{__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider:E,__relay_internal__pv__composerv2enabledrelayprovider:a}}};',
        };
      }
      if (url.startsWith('https://x.com/JeffreyCalm/status/')) {
        bump('x_status_html');
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            '<html><link rel="modulepreload" href="https://abs.twimg.com/x-web/x-web/assets/detail_query.js"></html>',
        };
      }
      if (url === 'https://abs.twimg.com/x-web/x-web/assets/detail_query.js') {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            'var d={params:{id:`QID_DETAIL_RELAY`,metadata:{},name:`TweetDetail`,operationKind:`query`,text:null,providedVariables:{__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider:re,__relay_internal__pv__replydownvoteenabledrelayprovider:ie}}};',
        };
      }

      // 4) Relay SearchByRawQuery -> asserts providedVariables & NO features param
      if (url.includes('/i/api/graphql/QID_SEARCH_RELAY/SearchByRawQuery')) {
        bump('gql_search');
        const parsedUrl = new URL(url);
        assert.equal(parsedUrl.searchParams.has('features'), false, 'Relay query must not pass legacy features param');
        const vars = JSON.parse(parsedUrl.searchParams.get('variables') || '{}');
        assert.equal(vars.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
        assert.equal(vars.__relay_internal__pv__brandpartnerlabelenabledrelayprovider, false);
        assert.equal(vars.product, 'Latest');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              search_by_raw_query: {
                search_timeline: {
                  timeline: {
                    instructions: [
                      {
                        entries: [
                          {
                            content: {
                              itemContent: {
                                tweet_results: {
                                  result: {
                                    __typename: 'Tweet',
                                    rest_id: 'r_relay_search_1',
                                    legacy: { entities: {}, lang: 'zh' },
                                    details: {
                                      created_at_ms: nowMs,
                                      full_text: '@JeffreyCalm 通过 x-web SearchByRawQuery 拉取到的回复',
                                    },
                                    counts: { reply_count: 0 },
                                    core: {
                                      user_results: {
                                        result: {
                                          rest_id: '4001',
                                          core: { screen_name: 'relay_search_user', name: 'Relay Search' },
                                        },
                                      },
                                    },
                                    reply_to_results: { rest_id: rootTweetId },
                                    reply_to_user_results: {
                                      rest_id: '1339413625270796289',
                                      result: { rest_id: '1339413625270796289', core: { screen_name: 'JeffreyCalm' } },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          }),
        };
      }

      // 5) Relay UserOriginalsTimeline -> returns recent original tweet with details/counts shape
      if (url.includes('/i/api/graphql/QID_PROFILE_RELAY/UserOriginalsTimeline')) {
        bump('gql_profile');
        const parsedUrl = new URL(url);
        const vars = JSON.parse(parsedUrl.searchParams.get('variables') || '{}');
        assert.equal(vars.screenName, 'JeffreyCalm');
        assert.equal(vars.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
        assert.equal(vars.__relay_internal__pv__composerv2enabledrelayprovider, false);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              user_result_by_screen_name: {
                result: {
                  profile_user_originals_timeline: {
                    timeline: {
                      instructions: [
                        {
                          entries: [
                            {
                              content: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: rootTweetId,
                                      legacy: { entities: {}, lang: 'zh' },
                                      details: {
                                        created_at_ms: nowMs - 3600 * 1000,
                                        full_text: '博主的新原帖（x-web Relay 格式）',
                                      },
                                      counts: { reply_count: 24 },
                                      core: {
                                        user_results: {
                                          result: {
                                            rest_id: '1339413625270796289',
                                            core: { screen_name: 'JeffreyCalm', name: 'Jeffrey.W' },
                                          },
                                        },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          ],
                        },
                      ],
                    },
                  },
                },
              },
            },
          }),
        };
      }

      // 6) Relay TweetDetail -> returns reply using details/reply_to_results + snake_case cursor_type!
      if (url.includes('/i/api/graphql/QID_DETAIL_RELAY/TweetDetail')) {
        bump('gql_detail');
        const parsedUrl = new URL(url);
        const vars = JSON.parse(parsedUrl.searchParams.get('variables') || '{}');
        assert.equal(vars.rankingMode, 'Recency');
        assert.equal(vars.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
        assert.equal(vars.__relay_internal__pv__replydownvoteenabledrelayprovider, false);
        if (vars.focalTweetId !== rootTweetId) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: { threaded_conversation_with_injections_v2: { instructions: [] } },
            }),
          };
        }
        if (vars.cursor === 'RELAY_SHOW_MORE_1') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: {
                threaded_conversation_with_injections_v2: {
                  instructions: [
                    {
                      entries: [
                        {
                          content: {
                            items: [
                              {
                                item: {
                                  itemContent: {
                                    tweet_results: {
                                      result: {
                                        __typename: 'Tweet',
                                        rest_id: 'r_relay_detail_p2',
                                        legacy: { entities: {}, lang: 'zh' },
                                        details: {
                                          created_at_ms: nowMs,
                                          full_text: '@JeffreyCalm 通过 snake_case cursor_type 翻页抓到的回复',
                                        },
                                        counts: { reply_count: 0 },
                                        core: {
                                          user_results: {
                                            result: {
                                              rest_id: '4003',
                                              core: { screen_name: 'relay_cursor_user', name: 'Relay Cursor' },
                                            },
                                          },
                                        },
                                        reply_to_results: { rest_id: rootTweetId },
                                        reply_to_user_results: { rest_id: '1339413625270796289' },
                                      },
                                    },
                                  },
                                },
                              },
                            ],
                          },
                        },
                      ],
                    },
                  ],
                },
              },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              threaded_conversation_with_injections_v2: {
                instructions: [
                  {
                    entries: [
                      {
                        content: {
                          items: [
                            {
                              item: {
                                itemContent: {
                                  tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      rest_id: 'r_relay_detail_p1',
                                      legacy: { entities: {}, lang: 'zh' },
                                      details: {
                                        created_at_ms: nowMs,
                                        full_text: '@JeffreyCalm 通过 x-web TweetDetail 抓到的真实回复',
                                      },
                                      counts: { reply_count: 0 },
                                      core: {
                                        user_results: {
                                          result: {
                                            rest_id: '4002',
                                            core: { screen_name: 'FatRichardChai', name: 'ffm' },
                                          },
                                        },
                                      },
                                      reply_to_results: { rest_id: rootTweetId },
                                      reply_to_user_results: {
                                        rest_id: '1339413625270796289',
                                        result: { rest_id: '1339413625270796289', core: { screen_name: 'JeffreyCalm' } },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                          ],
                        },
                      },
                      {
                        content: {
                          cursor_type: 'ShowMoreThreads',
                          value: 'RELAY_SHOW_MORE_1',
                        },
                      },
                    ],
                  },
                ],
              },
            },
          }),
        };
      }

      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      debugMode: true,
      recentWindowHours: 24,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: true, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  // First poll: discovers Relay ops + fetches all 5 replies (2 from mentions paginated across old parent + 1 search + 2 TweetDetail)
  const firstRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(firstRes.ok, true);
  assert.equal(firstRes.pulledCount, 5);
  assert.equal(fetchCounts.get('mentions_p2'), 1, 'mentions.json must paginate to page 2 even when page 1 references an old parent tweet');
  assert.equal(fetchCounts.get('x_home'), 1, 'x.com/home should only be fetched once');

  const queue = store.queue as Array<{ id: string; authorName: string; postUrl: string; postExcerpt: string }>;
  const byId = new Map(queue.map((i) => [i.id, i]));
  for (const id of ['r_rest_page1', 'r_rest_page2', 'r_relay_search_1', 'r_relay_detail_p1', 'r_relay_detail_p2']) {
    assert.ok(byId.has(id), `Expected reply ${id} to be extracted`);
  }
  assert.equal(byId.get('r_relay_detail_p1')!.authorName, 'FatRichardChai');
  assert.equal(byId.get('r_relay_detail_p1')!.postUrl, `https://x.com/JeffreyCalm/status/${rootTweetId}`);
  assert.ok(byId.get('r_relay_detail_p1')!.postExcerpt.includes('博主的新原帖'));

  // Cache should be persisted in chrome.storage.local
  const persistedCache = store.xGraphqlOpsCache as { mode?: string; ops?: Record<string, unknown> } | undefined;
  assert.ok(persistedCache && persistedCache.mode === 'relay');
  assert.ok(persistedCache.ops?.SearchByRawQuery);
  assert.ok(persistedCache.ops?.UserOriginalsTimeline);
  assert.ok(persistedCache.ops?.TweetDetail);

  // Second poll: ZERO additional discovery fetches AND ZERO dead REST calls!
  const deadRestBefore = fetchCounts.get('dead_rest') || 0;
  const secondRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(secondRes.ok, true);
  assert.equal(fetchCounts.get('x_home'), 1, 'Second poll must reuse cached Relay ops without re-fetching x.com/home');
  assert.equal(fetchCounts.get('x_status_html'), 1, 'Second poll must not re-fetch status HTML');
  assert.equal(
    fetchCounts.get('dead_rest'),
    deadRestBefore,
    'Second poll in relay mode must skip dead REST adaptive/profile/conversation endpoints',
  );
});

test('background.js applies cooldown on failed X GraphQL discovery so x.com/home is not fetched repeatedly in one poll', async () => {
  const nowStr = new Date(Date.now() - 10 * 60 * 1000).toUTCString();
  let homeFetches = 0;

  const files = buildExtensionFiles();
  const { sendMessage } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain !== 'x.com') return [];
      if (query.name === 'auth_token') return [{ name: 'auth_token', value: 'x-auth-token-cd', domain: '.x.com' }];
      if (query.name === 'ct0') return [{ name: 'ct0', value: 'x-ct0-token-cd', domain: '.x.com' }];
      if (query.name === 'twid') return [{ name: 'twid', value: 'u%3D999002', domain: '.x.com' }];
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('/i/api/2/notifications/mentions.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            globalObjects: {
              users: {
                '999002': { id_str: '999002', screen_name: 'CooldownUser', name: 'Cooldown' },
                '5001': { id_str: '5001', screen_name: 'fan1', name: 'Fan 1' },
              },
              tweets: {
                r1: {
                  id_str: 'r1',
                  full_text: '@CooldownUser 评论1',
                  created_at: nowStr,
                  user_id_str: '5001',
                  in_reply_to_status_id_str: '10001',
                  in_reply_to_user_id_str: '999002',
                  in_reply_to_screen_name: 'CooldownUser',
                  conversation_id_str: '10001',
                },
                r2: {
                  id_str: 'r2',
                  full_text: '@CooldownUser 评论2',
                  created_at: nowStr,
                  user_id_str: '5001',
                  in_reply_to_status_id_str: '10002',
                  in_reply_to_user_id_str: '999002',
                  in_reply_to_screen_name: 'CooldownUser',
                  conversation_id_str: '10002',
                },
              },
            },
            timeline: { instructions: [] },
          }),
        };
      }
      if (url.includes('/i/api/2/notifications/all.json')) {
        return { ok: true, status: 200, json: async () => ({ globalObjects: { users: {}, tweets: {} }, timeline: { instructions: [] } }) };
      }
      if (url === 'https://x.com/home') {
        homeFetches += 1;
        return { ok: true, status: 200, json: async () => ({}), text: async () => '<html>no bundles here</html>' };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      recentWindowHours: 24,
      platforms: {
        weibo: { enabled: false, mode: 'spare' },
        x: { enabled: true, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const res = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: false });
  assert.equal(res.ok, true);
  assert.equal(res.pulledCount, 2);
  assert.equal(homeFetches, 1, `Expected discovery cooldown to cap x.com/home fetches to 1, got ${homeFetches}`);
});

test('generateShieldIconPng emits valid PNG signatures for 16, 48, and 128px icons', () => {
  const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const size of [16, 48, 128]) {
    const buf = generateShieldIconPng(size);
    assert.ok(buf.length > 64);
    assert.equal(buf.subarray(0, 8).equals(pngMagic), true);
    assert.equal(buf.readUInt32BE(16), size);
    assert.equal(buf.readUInt32BE(20), size);
  }
});

test('pullAndMaybeScan and SCAN_ALL_PENDING enforce bounded AI_SCAN_CONCURRENCY=4 worker pool and beat sequential latency', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();
  const mockWeiboComments = Array.from({ length: 15 }, (_, idx) => ({
    idstr: `wb_pool_${idx + 1}`,
    text_raw: `并发测试评论 #${idx + 1}`,
    created_at: nowIso,
    user: { idstr: `u_pool_${idx + 1}`, screen_name: `PoolUser_${idx + 1}` },
    status: { idstr: 'post_pool_1', mblogid: 'MPool1', text_raw: '原博正文' },
  }));

  const aiLatencyMs = 45;
  let inFlight = 0;
  let maxInFlight = 0;
  let totalAiCalls = 0;

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        return { ok: true, status: 200, json: async () => ({ ok: 1, data: { comments: mockWeiboComments } }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        inFlight += 1;
        totalAiCalls += 1;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        await new Promise((r) => setTimeout(r, aiLatencyMs));
        inFlight -= 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.15, confidence: 0.92 },
              unfriendly_category: { choice: 'friendly', confidence: 0.9, probabilities: { friendly: 0.9 } },
              hostility_level: { score: 0.2, confidence: 0.9, probabilities: { '0': 0.9 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'test-pool-gemini-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'test-pool-gemini-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  // 1) pullAndMaybeScan with 15 comments
  const pollStart = Date.now();
  const pollRes = await sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: true });
  const pollElapsedMs = Date.now() - pollStart;

  assert.equal(pollRes.ok, true);
  assert.equal(pollRes.scannedCount, 15);
  assert.equal(totalAiCalls, 15);
  assert.ok(maxInFlight >= 2, `Expected concurrent AI calls in pullAndMaybeScan, got maxInFlight=${maxInFlight}`);
  assert.ok(maxInFlight <= 4, `pullAndMaybeScan must not exceed AI_SCAN_CONCURRENCY=4, got ${maxInFlight}`);
  assert.ok(
    pollElapsedMs < 15 * aiLatencyMs * 0.6,
    `Expected pullAndMaybeScan (${pollElapsedMs}ms) to be significantly faster than sequential baseline (${15 * aiLatencyMs}ms)`,
  );

  // 2) SCAN_ALL_PENDING with 20 pending comments
  inFlight = 0;
  maxInFlight = 0;
  totalAiCalls = 0;
  store.logs = [];
  store.queue = Array.from({ length: 20 }, (_, idx) => ({
    id: `pending_scan_${idx + 1}`,
    platform: 'weibo',
    authorName: `PendingUser_${idx + 1}`,
    authorUid: `pu_${idx + 1}`,
    text: `待扫描评论 #${idx + 1}`,
    postExcerpt: '原博',
    createdAt: nowIso,
    status: 'pending',
  }));

  const scanStart = Date.now();
  const scanRes = await sendMessage({ type: 'SCAN_ALL_PENDING', platform: 'all' });
  const scanElapsedMs = Date.now() - scanStart;

  assert.equal(scanRes.ok, true);
  assert.equal(scanRes.processed, 20);
  assert.equal(totalAiCalls, 20);
  assert.ok(maxInFlight >= 2, `Expected concurrent AI calls in SCAN_ALL_PENDING, got maxInFlight=${maxInFlight}`);
  assert.ok(maxInFlight <= 4, `SCAN_ALL_PENDING must not exceed AI_SCAN_CONCURRENCY=4, got ${maxInFlight}`);
  assert.ok(
    scanElapsedMs < 20 * aiLatencyMs * 0.6,
    `Expected SCAN_ALL_PENDING (${scanElapsedMs}ms) to be significantly faster than sequential baseline (${20 * aiLatencyMs}ms)`,
  );
  assert.equal((store.logs as Array<{ id: string }>).length, 20, 'All 20 scanned items must be logged without loss');
});

test('concurrent evaluateAndApplySingle preserves all state.logs and state.offenderHistory entries without lost updates', async () => {
  const files = buildExtensionFiles();
  const delays = [50, 10, 40, 15, 35, 5, 45, 20, 30, 12, 25, 8];
  let callIndex = 0;

  const { sendMessage, sandbox } = bootBackgroundSandbox(files, {
    fetchHandler: async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        const delay = delays[callIndex % delays.length];
        callIndex += 1;
        await new Promise((r) => setTimeout(r, delay));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.93, confidence: 0.95 },
              unfriendly_category: { choice: 'insult', confidence: 0.94, probabilities: { insult: 0.94 } },
              hostility_level: { score: 3, confidence: 0.95, probabilities: { '3': 0.95 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'test-concurrent-state-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'test-concurrent-state-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const getStateFn = sandbox.getState as () => Promise<{
    settings: Record<string, unknown>;
    stats: { scanned: number; flagged: number; kept: number; deleted: number; hidden: number; collapsed: number };
    logs: Array<{ id: string; action: string }>;
    offenderHistory: Array<{ id: string; status: string }>;
    jikeAccessToken: string;
    jikeRefreshToken: string;
    selfAccounts: Record<string, unknown>;
  }>;
  const evaluateFn = sandbox.evaluateAndApplySingle as (
    item: Record<string, unknown>,
    state: Record<string, unknown>,
  ) => Promise<unknown>;

  const state = await getStateFn();
  state.logs = [];
  state.offenderHistory = [];
  const nowIso = new Date().toISOString();
  const items = Array.from({ length: 12 }, (_, idx) => ({
    id: `concurrent_item_${idx + 1}`,
    platform: 'weibo',
    authorName: `Troll_${idx + 1}`,
    authorUid: `uid_troll_${idx + 1}`,
    text: `恶意评论 #${idx + 1}`,
    postExcerpt: '原帖',
    createdAt: nowIso,
    status: 'pending',
  }));

  await Promise.all(items.map((item) => evaluateFn(item, state)));

  assert.equal(state.logs.length, 12, 'All 12 concurrent evaluations must be recorded in state.logs');
  assert.equal(
    new Set(state.logs.map((entry) => entry.id)).size,
    12,
    'state.logs must contain all 12 unique item IDs with zero lost updates',
  );
  assert.equal(
    state.offenderHistory.length,
    12,
    'All 12 concurrent malicious hits must be recorded in state.offenderHistory',
  );
  assert.equal(
    new Set(state.offenderHistory.map((entry) => entry.id)).size,
    12,
    'state.offenderHistory must contain all 12 unique item IDs with zero lost updates',
  );
  assert.equal(state.stats.scanned, 12);
  assert.equal(state.stats.flagged, 12);
});

test('ENFORCE_COMMENTS_BATCH runs independent platforms concurrently while keeping same-platform items serialized within each 10-item chunk', async () => {
  const files = buildExtensionFiles();
  const perCallDelayMs = 60;
  let globalInFlight = 0;
  let maxGlobalInFlight = 0;
  const perPlatformInFlight: Record<string, number> = { weibo: 0, x: 0, jike: 0, threads: 0 };
  const maxPerPlatformInFlight: Record<string, number> = { weibo: 0, x: 0, jike: 0, threads: 0 };

  const trackPlatformCall = async (platform: 'weibo' | 'x' | 'jike' | 'threads') => {
    globalInFlight += 1;
    if (globalInFlight > maxGlobalInFlight) maxGlobalInFlight = globalInFlight;
    perPlatformInFlight[platform] += 1;
    if (perPlatformInFlight[platform] > maxPerPlatformInFlight[platform]) {
      maxPerPlatformInFlight[platform] = perPlatformInFlight[platform];
    }
    await new Promise((r) => setTimeout(r, perCallDelayMs));
    perPlatformInFlight[platform] -= 1;
    globalInFlight -= 1;
  };

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain === 'weibo.com' && query.name === 'SUB') {
        return [{ name: 'SUB', value: 'weibo_sub_mock_value_12345', domain: '.weibo.com' }];
      }
      if (query.domain === 'weibo.com' && query.name === 'XSRF-TOKEN') {
        return [{ name: 'XSRF-TOKEN', value: 'weibo_xsrf_mock_value', domain: 'weibo.com' }];
      }
      if (query.domain === 'x.com' && query.name === 'auth_token') {
        return [{ name: 'auth_token', value: 'x_auth_token_mock_123456', domain: '.x.com' }];
      }
      if (query.domain === 'x.com' && query.name === 'ct0') {
        return [{ name: 'ct0', value: 'x_ct0_csrf_mock_123456', domain: '.x.com' }];
      }
      const isThreads =
        (typeof query.url === 'string' && query.url.includes('threads.com')) ||
        query.domain === 'threads.com' ||
        query.domain === 'threads.net';
      if (isThreads) {
        const all = [
          { name: 'sessionid', value: 'threads_session_mock_123456', domain: '.threads.com' },
          { name: 'csrftoken', value: 'threads_csrf_mock_123456', domain: '.threads.com' },
          { name: 'ds_user_id', value: '99887766', domain: '.threads.com' },
        ];
        return query.name ? all.filter((c) => c.name === query.name) : all;
      }
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        await trackPlatformCall('weibo');
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('x.com/i/api/graphql') && url.includes('ModerateTweet')) {
        await trackPlatformCall('x');
        return { ok: true, status: 200, json: async () => ({ data: { moderate_tweet: {} } }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/comments/hide')) {
        await trackPlatformCall('jike');
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/notifications/stop')) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('threads.com/api/graphql')) {
        await trackPlatformCall('threads');
        return { ok: true, status: 200, json: async () => ({ data: { xdt_text_app_hide_reply: { success: true } } }) };
      }
      if (url.includes('threads.com/activity/replies')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => '<html>"DTSGInitialData",[],{"token":"dtsg_tok"},"LSD",[],{"token":"lsd_tok"}</html>',
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  store.jikeAccessToken = 'jike_mock_token';
  store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '98765432109876543',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };

  const nowIso = new Date().toISOString();
  const queueItems = [
    { id: 'wb_1', platform: 'weibo', authorName: 'W1', text: 'w1', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'x_1', platform: 'x', authorName: 'X1', text: 'x1', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'jk_1', platform: 'jike', authorName: 'J1', text: 'j1', targetType: 'ORIGINAL_POST', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'th_1', platform: 'threads', authorName: 'T1', text: 't1', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'wb_2', platform: 'weibo', authorName: 'W2', text: 'w2', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'x_2', platform: 'x', authorName: 'X2', text: 'x2', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'jk_2', platform: 'jike', authorName: 'J2', text: 'j2', targetType: 'ORIGINAL_POST', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'th_2', platform: 'threads', authorName: 'T2', text: 't2', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'wb_3', platform: 'weibo', authorName: 'W3', text: 'w3', createdAt: nowIso, status: 'dry_run_flagged' },
    { id: 'x_3', platform: 'x', authorName: 'X3', text: 'x3', createdAt: nowIso, status: 'dry_run_flagged' },
  ];
  store.queue = queueItems;
  store.logs = [];
  store.offenderHistory = [];

  const startedAt = Date.now();
  const res = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: queueItems.map((it) => ({ platform: it.platform, id: it.id })),
  });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(res.ok, true);
  assert.equal(res.deletedCount, 3);
  assert.equal(res.hiddenCount, 5);
  assert.equal(res.collapsedCount, 2);
  assert.equal((res.errors as unknown[]).length, 0);

  assert.ok(
    maxGlobalInFlight >= 2,
    `Expected independent platforms to enforce concurrently, got maxGlobalInFlight=${maxGlobalInFlight}`,
  );
  for (const plat of ['weibo', 'x', 'jike', 'threads'] as const) {
    assert.equal(
      maxPerPlatformInFlight[plat],
      1,
      `Same-platform enforcement for ${plat} must remain strictly serialized (got ${maxPerPlatformInFlight[plat]})`,
    );
  }
  assert.ok(
    elapsedMs < 10 * perCallDelayMs * 0.75,
    `Expected parallel platform lanes (${elapsedMs}ms) to beat sequential 10-item chunk (${10 * perCallDelayMs}ms)`,
  );
  assert.equal((store.logs as Array<unknown>).length, 10);
  assert.equal((store.offenderHistory as Array<unknown>).length, 10);
});

test('discoverThreadsHideMutation deduplicates concurrent cache-miss calls, times out hung chunks, and aborts remaining fetches on first match', async () => {
  const files = buildExtensionFiles();
  const fetchedCounts = new Map<string, number>();
  let chunk1Aborted = false;
  let hungAborts = 0;

  const matchingJs = `__d("BarcelonaHideReplyMutation_threadsRelayOperation",[],(function(a,b,c,d,e,f){f.exports="1122334455667788"}),null);__d("BarcelonaHideReplyMutation.threads.graphql",[],(function(){var e={argumentDefinitions:[{kind:"LocalArgument",name:"mediaID"}]};}));`;

  const makeAbortError = () => {
    const err = new Error('The operation was aborted');
    err.name = 'AbortError';
    return err;
  };

  const { sandbox, store } = bootBackgroundSandbox(files, {
    fetchHandler: async (url, init) => {
      fetchedCounts.set(url, (fetchedCounts.get(url) || 0) + 1);
      if (url.includes('chunk1.js') || url.includes('hung_')) {
        return new Promise((_resolve, reject) => {
          const onAbort = () => {
            if (url.includes('chunk1.js')) chunk1Aborted = true;
            if (url.includes('hung_')) hungAborts += 1;
            reject(makeAbortError());
          };
          if (init?.signal?.aborted) {
            onAbort();
            return;
          }
          init?.signal?.addEventListener('abort', onAbort, { once: true });
        });
      }
      if (url.includes('chunk2.js')) {
        await new Promise((r) => setTimeout(r, 60));
        return { ok: true, status: 200, json: async () => ({}), text: async () => '/* no mutation here */' };
      }
      if (url.includes('chunk3.js')) {
        await new Promise((r) => setTimeout(r, 20));
        return { ok: true, status: 200, json: async () => ({}), text: async () => matchingJs };
      }
      await new Promise((r) => setTimeout(r, 60));
      return { ok: true, status: 200, json: async () => ({}), text: async () => '/* later chunk */' };
    },
  });

  const discoverFn = sandbox.discoverThreadsHideMutation as (
    origin: string,
    htmlSource: string,
    options?: { chunkTimeoutMs?: number },
  ) => Promise<{ opName: string; docId: string; argNames: string[] } | null>;

  // Scenario A: single-flight dedup + abort hung sibling + skip unstarted later chunks
  const htmlWith6Chunks = `
    "BarcelonaPostOverflowMenuLoggedInContent.react":{"r":["k1","k2","k3","k4","k5","k6"]}
    "k1":{"type":"js","src":"https://static.cdninstagram.com/chunk1.js"}
    "k2":{"type":"js","src":"https://static.cdninstagram.com/chunk2.js"}
    "k3":{"type":"js","src":"https://static.cdninstagram.com/chunk3.js"}
    "k4":{"type":"js","src":"https://static.cdninstagram.com/chunk4.js"}
    "k5":{"type":"js","src":"https://static.cdninstagram.com/chunk5.js"}
    "k6":{"type":"js","src":"https://static.cdninstagram.com/chunk6.js"}
  `;

  const [resA, resB] = await Promise.all([
    discoverFn('https://www.threads.com', htmlWith6Chunks, { chunkTimeoutMs: 250 }),
    discoverFn('https://www.threads.com', htmlWith6Chunks, { chunkTimeoutMs: 250 }),
  ]);

  assert.ok(resA && resB);
  assert.equal(resA.docId, '1122334455667788');
  assert.equal(resB.docId, '1122334455667788');
  assert.equal(
    fetchedCounts.get('https://static.cdninstagram.com/chunk3.js'),
    1,
    'Concurrent cache-miss calls must be deduplicated via single-flight promise',
  );
  assert.equal(chunk1Aborted, true, 'In-flight hung chunk1.js must be aborted when chunk3.js matches');
  assert.equal(
    fetchedCounts.has('https://static.cdninstagram.com/chunk5.js'),
    false,
    'Unstarted chunk5.js must not be fetched after Hide mutation is found',
  );
  assert.equal(
    fetchedCounts.has('https://static.cdninstagram.com/chunk6.js'),
    false,
    'Unstarted chunk6.js must not be fetched after Hide mutation is found',
  );

  // Scenario B: hung chunk fetches terminate within chunkTimeoutMs instead of stalling forever
  delete store.threadsHideMutationCache;
  const htmlWithHungChunks = `
    "BarcelonaPostOverflowMenuLoggedInContent.react":{"r":["h1","h2"]}
    "h1":{"type":"js","src":"https://static.cdninstagram.com/hung_1.js"}
    "h2":{"type":"js","src":"https://static.cdninstagram.com/hung_2.js"}
  `;
  const hungStart = Date.now();
  const missRes = await discoverFn('https://www.threads.com', htmlWithHungChunks, { chunkTimeoutMs: 70 });
  const hungElapsedMs = Date.now() - hungStart;

  assert.equal(missRes, null);
  assert.equal(hungAborts, 2, 'Both hung chunk fetches must be aborted by timeout');
  assert.ok(hungElapsedMs < 500, `Hung discovery should time out quickly, took ${hungElapsedMs}ms`);
});

test('Threads hide-for-everyone discovers useTHHushMutationHushMutation via Bootloader, ignores HidePost, normalizes composite PK, recognizes XDTTextAppHushReplyResponse, and retries stale cached doc_id', async () => {
  const files = buildExtensionFiles();
  const bootloaderCalls: string[] = [];
  const gqlBodies: URLSearchParams[] = [];

  // Reproduces real Threads /activity/replies SSR HTML where BarcelonaPostOverflowMenuLoggedInContent is lazy-loaded (absent from initial compMap)
  const ssrHtmlWithoutOverflowMenu = `
    <!doctype html><html><body>
      <script type="application/json">{"require":[["DTSGInitialData",[],{"token":"dtsg_live_123"}],["LSD",[],{"token":"lsd_live_456"}]]}</script>
      <script>"client_revision":1032998877,"haste_session":"20481.HYP:barcelona_web_pkg.2.1...0"</script>
    </body></html>
  `;

  const noiseChunkJs = `
    __d("useBarcelonaHidePostMutation.threads.graphql",[],(function(t,n,r,o,a,i){var e={kind:"Request",params:{id:"99999999999999999",metadata:{},name:"useBarcelonaHidePostMutation",operationKind:"mutation",text:null}};a.exports=e}),null);
    __d("useTHUnhushMutationUnhushMutation.threads.graphql",[],(function(t,n,r,o,a,i){var e={kind:"Request",params:{id:"88888888888888888",metadata:{},name:"useTHUnhushMutationUnhushMutation",operationKind:"mutation",text:null}};a.exports=e}),null);
  `;

  const hushChunkJs = `
    __d("useTHHushMutationHushMutation.threads.graphql",[],(function(t,n,r,o,a,i){"use strict";var e=(function(){var e=[{defaultValue:null,kind:"LocalArgument",name:"mediaID"}],t=[{alias:"record",args:[{kind:"Variable",name:"media_id",variableName:"mediaID"}],concreteType:"XDTTextAppHushReplyResponse",kind:"LinkedField",name:"xdt_text_app_hush_reply",plural:!1,selections:[{alias:null,args:null,kind:"ScalarField",name:"__typename",storageKey:null}],storageKey:null}];return{fragment:{argumentDefinitions:e,kind:"Fragment",metadata:null,name:"useTHHushMutationHushMutation",selections:t,type:"Mutation",abstractKey:null},kind:"Request",operation:{argumentDefinitions:e,kind:"Operation",name:"useTHHushMutationHushMutation",selections:t},params:{id:"40638286462481339",metadata:{is_fully_www_executable:!0},name:"useTHHushMutationHushMutation",operationKind:"mutation",text:null}}})();a.exports=e}),null);
  `;

  const bootloaderPayload =
    'for (;;);' +
    JSON.stringify({
      hrp: {
        allResources: ['k_noise', 'k_hush'],
        hsrp: {
          hblp: {
            rsrcMap: {
              k_noise: { type: 'js', src: 'https://static.cdninstagram.com/rsrc.php/noise_menu.js' },
              k_hush: { type: 'js', src: 'https://static.cdninstagram.com/rsrc.php/hush_mutation.js' },
            },
          },
        },
      },
    });

  const { sandbox, store } = bootBackgroundSandbox(files, {
    cookiesHandler: () => [
      { name: 'sessionid', value: 'sess_ok', domain: '.threads.com' },
      { name: 'csrftoken', value: 'csrf_ok', domain: '.threads.com' },
      { name: 'ds_user_id', value: '70123456789', domain: '.threads.com' },
    ],
    fetchHandler: async (url, init) => {
      if (url.includes('/activity/replies')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => ssrHtmlWithoutOverflowMenu,
        };
      }
      if (url.includes('/ajax/bootloader-endpoint/')) {
        bootloaderCalls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => bootloaderPayload,
        };
      }
      if (url.includes('noise_menu.js')) {
        return { ok: true, status: 200, json: async () => ({}), text: async () => noiseChunkJs };
      }
      if (url.includes('hush_mutation.js')) {
        return { ok: true, status: 200, json: async () => ({}), text: async () => hushChunkJs };
      }
      if (url.includes('/api/graphql')) {
        const params = new URLSearchParams(String(init?.body || ''));
        gqlBodies.push(params);
        if (params.get('doc_id') === '11111111111111111') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ errors: [{ message: 'Persisted query not found' }] }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { record: { __typename: 'XDTTextAppHushReplyResponse' } } }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  const hideFn = sandbox.hideThreadsReplyForEveryone as (
    item: { id: string; targetId?: string },
    preResolvedSession?: Record<string, unknown>,
  ) => Promise<boolean>;

  const session = {
    loggedIn: true,
    baseOrigin: 'https://www.threads.com',
    csrftoken: 'csrf_ok',
    selfUid: '70123456789',
  };

  // Scenario 1: Cold cache -> fetches SSR HTML -> misses compMap -> calls Bootloader -> ignores HidePost/Unhush -> discovers useTHHushMutationHushMutation
  const ok1 = await hideFn({ id: '3541234567890_998877', targetId: '3540000000000' }, session);
  assert.equal(ok1, true);
  assert.equal(bootloaderCalls.length, 1, 'Expected one Bootloader endpoint call');
  assert.ok(
    bootloaderCalls[0].includes('modules=BarcelonaPostOverflowMenuLoggedInContent.react'),
    `Unexpected bootloader URL: ${bootloaderCalls[0]}`,
  );
  assert.ok(bootloaderCalls[0].includes('__rev=1032998877'));
  assert.ok(bootloaderCalls[0].includes('__hs=20481.HYP'));
  assert.ok(bootloaderCalls[0].includes('lsd=lsd_live_456'));

  assert.equal(gqlBodies.length, 1);
  assert.equal(gqlBodies[0].get('doc_id'), '40638286462481339');
  assert.equal(gqlBodies[0].get('fb_api_req_friendly_name'), 'useTHHushMutationHushMutation');
  assert.deepEqual(JSON.parse(gqlBodies[0].get('variables') || '{}'), { mediaID: '3541234567890' });

  const cached = store.threadsHideMutationCache as { opName: string; docId: string; argNames: string[] };
  assert.equal(cached.opName, 'useTHHushMutationHushMutation');
  assert.equal(cached.docId, '40638286462481339');
  assert.deepEqual(cached.argNames, ['mediaID']);

  // Scenario 2: Stale cached doc_id fails on first GraphQL call -> invalidates cache, refreshes via Bootloader, retries, and succeeds
  store.threadsHideMutationCache = {
    opName: 'useTHHushMutationHushMutation',
    docId: '11111111111111111',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };

  const ok2 = await hideFn({ id: '3549999999999_12345' }, session);
  assert.equal(ok2, true);
  assert.equal(bootloaderCalls.length, 2, 'Expected Bootloader refresh after stale cached doc_id failed');
  assert.equal(gqlBodies.length, 3, 'Expected stale doc_id attempt followed by refreshed doc_id retry');
  assert.equal(gqlBodies[1].get('doc_id'), '11111111111111111');
  assert.equal(gqlBodies[2].get('doc_id'), '40638286462481339');
  assert.deepEqual(JSON.parse(gqlBodies[2].get('variables') || '{}'), { mediaID: '3549999999999' });
});

test('runChunkedBatchEnforce in options.js skips per-chunk refreshState and refreshes once in finally', () => {
  const files = buildExtensionFiles();
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const startIdx = optionsJs.indexOf('async function runChunkedBatchEnforce(items)');
  assert.ok(startIdx >= 0, 'runChunkedBatchEnforce must exist in options.js');
  const endIdx = optionsJs.indexOf("document.getElementById('friendlyModalCancelBtn')", startIdx);
  assert.ok(endIdx > startIdx);
  const fnBody = optionsJs.slice(startIdx, endIdx);

  const refreshCalls = fnBody.match(/await\s+refreshState\s*\(/g) || [];
  assert.equal(
    refreshCalls.length,
    1,
    `Expected exactly 1 await refreshState() call (in finally), found ${refreshCalls.length}`,
  );
  const finallyIdx = fnBody.indexOf('finally');
  const refreshIdx = fnBody.indexOf('await refreshState(');
  assert.ok(finallyIdx > 0 && refreshIdx > finallyIdx, 'The single refreshState() call must be inside finally');
  assert.ok(fnBody.includes('selectedKeys.delete(itemKey(it))'), 'Per-chunk selection cleanup must remain intact');
  assert.ok(fnBody.includes('BATCH_CLEAN_DELAY_MS'), 'Inter-chunk BATCH_CLEAN_DELAY_MS must remain intact');
});

test('timing benchmark: 15-comment poll and 20-comment multi-platform enforcement stay well below sequential baselines', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();

  // Benchmark 1: 15-comment automatic poll (50ms mocked AI latency => 750ms sequential baseline vs ~200ms bounded pool)
  const pollPerItemMs = 50;
  const pollSequentialBaselineMs = 15 * pollPerItemMs;
  const pollComments = Array.from({ length: 15 }, (_, idx) => ({
    idstr: `bench_poll_${idx + 1}`,
    text_raw: `基准测试评论 #${idx + 1}`,
    created_at: nowIso,
    user: { idstr: `bu_${idx + 1}`, screen_name: `BenchUser_${idx + 1}` },
    status: { idstr: 'bench_post', mblogid: 'MBench', text_raw: '原博' },
  }));

  const pollEnv = bootBackgroundSandbox(files, {
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        return { ok: true, status: 200, json: async () => ({ ok: 1, data: { comments: pollComments } }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        await new Promise((r) => setTimeout(r, pollPerItemMs));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.1, confidence: 0.9 },
              unfriendly_category: { choice: 'friendly', confidence: 0.9, probabilities: { friendly: 0.9 } },
              hostility_level: { score: 0, confidence: 0.9, probabilities: { '0': 0.9 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await pollEnv.sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'bench-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'bench-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const pollStart = Date.now();
  const pollRes = await pollEnv.sendMessage({ type: 'PULL_RECEIVED_COMMENTS', autoScan: true });
  const pollWallMs = Date.now() - pollStart;
  assert.equal(pollRes.scannedCount, 15);
  assert.ok(
    pollWallMs < pollSequentialBaselineMs * 0.55,
    `15-comment poll regression: ${pollWallMs}ms vs sequential baseline ${pollSequentialBaselineMs}ms`,
  );

  // Benchmark 2: 20-comment multi-platform enforcement (2 chunks of 10 + 3000ms BATCH_CLEAN_DELAY_MS; 120ms/item => 5400ms sequential vs ~3720ms parallel)
  const enforcePerItemMs = 120;
  const enforceSequentialBaselineMs = 20 * enforcePerItemMs + 3000;
  const enforceEnv = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain === 'weibo.com' && query.name === 'SUB') {
        return [{ name: 'SUB', value: 'weibo_sub_mock_value_12345', domain: '.weibo.com' }];
      }
      if (query.domain === 'weibo.com' && query.name === 'XSRF-TOKEN') {
        return [{ name: 'XSRF-TOKEN', value: 'weibo_xsrf_mock_value', domain: 'weibo.com' }];
      }
      if (query.domain === 'x.com' && query.name === 'auth_token') {
        return [{ name: 'auth_token', value: 'x_auth_token_mock_123456', domain: '.x.com' }];
      }
      if (query.domain === 'x.com' && query.name === 'ct0') {
        return [{ name: 'ct0', value: 'x_ct0_csrf_mock_123456', domain: '.x.com' }];
      }
      const isThreads =
        (typeof query.url === 'string' && query.url.includes('threads.com')) ||
        query.domain === 'threads.com' ||
        query.domain === 'threads.net';
      if (isThreads) {
        const all = [
          { name: 'sessionid', value: 'threads_session_mock_123456', domain: '.threads.com' },
          { name: 'csrftoken', value: 'threads_csrf_mock_123456', domain: '.threads.com' },
          { name: 'ds_user_id', value: '99887766', domain: '.threads.com' },
        ];
        return query.name ? all.filter((c) => c.name === query.name) : all;
      }
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        await new Promise((r) => setTimeout(r, enforcePerItemMs));
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('x.com/i/api/graphql') && url.includes('ModerateTweet')) {
        await new Promise((r) => setTimeout(r, enforcePerItemMs));
        return { ok: true, status: 200, json: async () => ({ data: { moderate_tweet: {} } }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/comments/hide')) {
        await new Promise((r) => setTimeout(r, enforcePerItemMs));
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/notifications/stop')) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('threads.com/api/graphql')) {
        await new Promise((r) => setTimeout(r, enforcePerItemMs));
        return { ok: true, status: 200, json: async () => ({ data: { xdt_text_app_hide_reply: { success: true } } }) };
      }
      if (url.includes('threads.com/activity/replies')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => '<html>"DTSGInitialData",[],{"token":"dtsg_tok"},"LSD",[],{"token":"lsd_tok"}</html>',
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  enforceEnv.store.jikeAccessToken = 'jike_bench_tok';
  enforceEnv.store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '98765432109876543',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };

  const platforms = ['weibo', 'x', 'jike', 'threads'] as const;
  const batchQueue = Array.from({ length: 20 }, (_, idx) => {
    const platform = platforms[idx % platforms.length];
    return {
      id: `bench_enf_${platform}_${idx + 1}`,
      platform,
      authorName: `User_${idx + 1}`,
      text: `batch item #${idx + 1}`,
      targetType: 'ORIGINAL_POST',
      createdAt: nowIso,
      status: 'dry_run_flagged',
    };
  });
  enforceEnv.store.queue = batchQueue;

  const enforceStart = Date.now();
  const enforceRes = await enforceEnv.sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: batchQueue.map((it) => ({ platform: it.platform, id: it.id })),
  });
  const enforceWallMs = Date.now() - enforceStart;

  assert.equal(enforceRes.ok, true);
  assert.equal(enforceRes.deletedCount, 5);
  assert.equal(enforceRes.hiddenCount, 10);
  assert.equal(enforceRes.collapsedCount, 5);
  assert.ok(
    enforceWallMs >= 2900,
    `Expected BATCH_CLEAN_DELAY_MS=3000 between 10-item chunks, got ${enforceWallMs}ms`,
  );
  assert.ok(
    enforceWallMs < enforceSequentialBaselineMs - 700,
    `20-comment multi-platform enforcement regression: ${enforceWallMs}ms vs sequential baseline ${enforceSequentialBaselineMs}ms`,
  );
});

test('150-second slow poll with overlapping alarms and RUN_NOW keeps single active poll via heartbeat lease and runs one follow-up rerun', async () => {
  const files = buildExtensionFiles();
  let virtualNow = 1_700_000_000_000;
  let activePlatformFetches = 0;
  let maxConcurrentPlatformFetches = 0;
  let totalPlatformFetches = 0;
  let aiCalls = 0;
  const leaseSnapshots: Array<{ ownerId: string; acquiredAt: number; heartbeatAt: number; expiresAt: number }> = [];

  const comments = Array.from({ length: 15 }, (_, idx) => ({
    idstr: `slow_poll_${idx + 1}`,
    text_raw: `慢速轮询评论 #${idx + 1}`,
    created_at: new Date(virtualNow - idx * 1000).toISOString(),
    user: { idstr: `spu_${idx + 1}`, screen_name: `SlowUser_${idx + 1}` },
    status: { idstr: 'sp_post', mblogid: 'MSlow', text_raw: '原博' },
  }));

  let triggerOverlapCheck: (() => Promise<void>) | null = null;
  let alarm60Fired = false;
  let alarm120Fired = false;
  let runNowRes1: Record<string, unknown> | null = null;
  let runNowRes2: Record<string, unknown> | null = null;

  const { sendMessage, sessionStore, triggerAlarm } = bootBackgroundSandbox(files, {
    enableSessionStorage: true,
    enableNavigatorLocks: true,
    nowProvider: () => virtualNow,
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        totalPlatformFetches += 1;
        activePlatformFetches += 1;
        if (activePlatformFetches > maxConcurrentPlatformFetches) {
          maxConcurrentPlatformFetches = activePlatformFetches;
        }
        virtualNow += 5_000;
        await new Promise((r) => setTimeout(r, 15));
        activePlatformFetches -= 1;
        return { ok: true, status: 200, json: async () => ({ ok: 1, data: { comments } }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        aiCalls += 1;
        // Advance 10s per AI call => 15 calls = 150s (> old 120s TTL)
        virtualNow += 10_000;
        await new Promise((r) => setTimeout(r, 10));
        if (sessionStore.pollLease) {
          leaseSnapshots.push(
            structuredClone(
              sessionStore.pollLease as {
                ownerId: string;
                acquiredAt: number;
                heartbeatAt: number;
                expiresAt: number;
              },
            ),
          );
        }
        if (triggerOverlapCheck) {
          await triggerOverlapCheck();
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.12, confidence: 0.9 },
              unfriendly_category: { choice: 'friendly', confidence: 0.9, probabilities: { friendly: 0.9 } },
              hostility_level: { score: 0, confidence: 0.9, probabilities: { '0': 0.9 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'slow-poll-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'slow-poll-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  const pollStartVirtual = virtualNow;
  triggerOverlapCheck = async () => {
    const elapsedVirtual = virtualNow - pollStartVirtual;
    if (!alarm60Fired && elapsedVirtual >= 60_000) {
      alarm60Fired = true;
      await triggerAlarm('MULTI_PLATFORM_GUARD_POLL');
      runNowRes1 = await sendMessage({ type: 'RUN_NOW' });
    }
    if (!alarm120Fired && elapsedVirtual >= 125_000) {
      alarm120Fired = true;
      await triggerAlarm('MULTI_PLATFORM_GUARD_POLL');
      runNowRes2 = await sendMessage({ type: 'RUN_NOW' });
    }
  };

  const firstPollRes = await sendMessage({ type: 'RUN_NOW' });
  // Allow the single queued pendingRerun follow-up poll to complete
  await new Promise((r) => setTimeout(r, 80));

  assert.equal(firstPollRes.ok, true);
  assert.equal(firstPollRes.scannedCount, 15);
  assert.equal(alarm60Fired, true, '60s alarm overlap must have fired during 150s poll');
  assert.equal(alarm120Fired, true, '120s+ alarm overlap must have fired during 150s poll');
  assert.deepEqual(structuredClone(runNowRes1), {
    ok: true,
    skipped: true,
    reason: 'busy',
    pulledCount: 0,
    newCount: 0,
    platformErrors: {},
  });
  assert.deepEqual(structuredClone(runNowRes2), {
    ok: true,
    skipped: true,
    reason: 'busy',
    pulledCount: 0,
    newCount: 0,
    platformErrors: {},
  });
  assert.equal(
    maxConcurrentPlatformFetches,
    1,
    'Only one poll may execute platform fetches at a time',
  );
  assert.equal(
    totalPlatformFetches,
    2,
    'Expected initial poll + exactly one coalesced follow-up rerun from RUN_NOW',
  );
  assert.equal(aiCalls, 15, 'All 15 comments scanned once with zero duplicate AI calls');
  assert.ok(leaseSnapshots.length >= 2, 'Expected heartbeat lease snapshots during scan');
  assert.ok(
    leaseSnapshots[leaseSnapshots.length - 1].heartbeatAt > leaseSnapshots[0].acquiredAt,
    'Poll lease heartbeatAt must advance during slow poll',
  );
  assert.equal(sessionStore.pollLease, undefined, 'Poll lease must be released after completion');
});

test('concurrent pullAndMaybeScan, SCAN_SINGLE_COMMENT, ENFORCE_COMMENTS_BATCH, UPDATE_SETTINGS, ADD_WHITELIST_USER, and X_SELF_CAPTURED lose zero updates', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();
  const aiCallsByText = new Map<string, number>();

  const existingQueue = [
    {
      id: 'existing_scan_1',
      platform: 'weibo',
      authorName: 'ManualScanUser',
      authorUid: 'msu_1',
      text: '手动扫描恶意评论',
      postExcerpt: '原博',
      createdAt: nowIso,
      status: 'pending',
    },
    {
      id: 'existing_enforce_1',
      platform: 'weibo',
      authorName: 'EnforceUser1',
      authorUid: 'eu_1',
      text: '批量清理评论1',
      postExcerpt: '原博',
      createdAt: nowIso,
      status: 'dry_run_flagged',
    },
    {
      id: 'existing_enforce_2',
      platform: 'weibo',
      authorName: 'EnforceUser2',
      authorUid: 'eu_2',
      text: '批量清理评论2',
      postExcerpt: '原博',
      createdAt: nowIso,
      status: 'dry_run_flagged',
    },
  ];

  const pulledWeiboComments = [
    {
      idstr: 'pulled_1',
      text_raw: '后台拉取评论1',
      created_at: nowIso,
      user: { idstr: 'pu_1', screen_name: 'PulledUser1' },
      status: { idstr: 'p1', mblogid: 'MP1', text_raw: '原博' },
    },
    {
      idstr: 'pulled_2',
      text_raw: '后台拉取评论2',
      created_at: nowIso,
      user: { idstr: 'pu_2', screen_name: 'PulledUser2' },
      status: { idstr: 'p2', mblogid: 'MP2', text_raw: '原博' },
    },
    {
      idstr: 'pulled_3',
      text_raw: '后台拉取评论3',
      created_at: nowIso,
      user: { idstr: 'pu_3', screen_name: 'PulledUser3' },
      status: { idstr: 'p3', mblogid: 'MP3', text_raw: '原博' },
    },
  ];

  const { sendMessage, store, sandbox } = bootBackgroundSandbox(files, {
    enableSessionStorage: true,
    enableNavigatorLocks: true,
    fetchHandler: async (url, init) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        await new Promise((r) => setTimeout(r, 40));
        return { ok: true, status: 200, json: async () => ({ ok: 1, data: { comments: pulledWeiboComments } }) };
      }
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        await new Promise((r) => setTimeout(r, 35));
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        const body = String(init?.body || '');
        const match = body.match(/received_comment\\":\\"([^\\"]+)/);
        const commentText = match ? match[1] : body.slice(0, 40);
        aiCallsByText.set(commentText, (aiCallsByText.get(commentText) || 0) + 1);
        await new Promise((r) => setTimeout(r, 30));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.91, confidence: 0.95 },
              unfriendly_category: { choice: 'insult_abuse', confidence: 0.95, probabilities: { insult_abuse: 0.95 } },
              hostility_level: { score: 3, confidence: 0.95, probabilities: { '3': 0.95 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'concurrent-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'concurrent-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  store.queue = structuredClone(existingQueue);
  store.logs = [];
  store.offenderHistory = [];
  store.stats = { scanned: 0, deleted: 0, hidden: 0, collapsed: 0, flagged: 0, kept: 0 };

  // Launch all concurrent handlers together
  const [pollRes, singleRes, duplicateSingleRes, enforceRes, settingsRes, whitelistRes, xSelfRes] =
    await Promise.all([
      sendMessage({ type: 'RUN_NOW' }),
      sendMessage({ type: 'SCAN_SINGLE_COMMENT', id: 'existing_scan_1', platform: 'weibo' }),
      sendMessage({ type: 'SCAN_SINGLE_COMMENT', id: 'existing_scan_1', platform: 'weibo' }),
      sendMessage({
        type: 'ENFORCE_COMMENTS_BATCH',
        items: [
          { id: 'existing_enforce_1', platform: 'weibo' },
          { id: 'existing_enforce_2', platform: 'weibo' },
        ],
      }),
      sendMessage({
        type: 'UPDATE_SETTINGS',
        settings: {
          unfriendlyThreshold: 0.83,
          language: 'en',
        },
      }),
      sendMessage({ type: 'ADD_WHITELIST_USER', identifier: '@VipFriend' }),
      sendMessage({ type: 'X_SELF_CAPTURED', handle: 'MyXHandle' }),
    ]);

  assert.equal(pollRes.ok, true);
  assert.equal(singleRes.ok, true);
  assert.equal(duplicateSingleRes.ok, true);
  assert.equal(
    duplicateSingleRes.skipped,
    true,
    'Second concurrent SCAN_SINGLE_COMMENT on same in-flight item must be skipped via inFlightItemKeys',
  );
  assert.equal(enforceRes.ok, true);
  assert.equal(enforceRes.deletedCount, 2);
  assert.equal(settingsRes.ok, true);
  assert.equal(whitelistRes.ok, true);
  assert.equal(xSelfRes.ok, true);

  // Verify zero duplicate AI calls per comment
  for (const [text, count] of aiCallsByText.entries()) {
    assert.equal(count, 1, `Comment "${text}" must be evaluated by AI exactly once, got ${count}`);
  }

  // Verify queue preserved all 6 items with accurate final statuses
  const finalQueue = store.queue as Array<{ id: string; status: string }>;
  const statusById = new Map(finalQueue.map((q) => [q.id, q.status]));
  assert.equal(finalQueue.length, 6, 'All 3 existing + 3 pulled items must be present in queue');
  assert.equal(statusById.get('existing_scan_1'), 'dry_run_flagged');
  assert.equal(statusById.get('existing_enforce_1'), 'deleted');
  assert.equal(statusById.get('existing_enforce_2'), 'deleted');
  assert.equal(statusById.get('pulled_1'), 'dry_run_flagged');
  assert.equal(statusById.get('pulled_2'), 'dry_run_flagged');
  assert.equal(statusById.get('pulled_3'), 'dry_run_flagged');

  // Verify stats preserved all increments (4 scanned + flagged, 2 deleted)
  const finalStats = store.stats as { scanned: number; flagged: number; deleted: number };
  assert.equal(finalStats.scanned, 4, 'Zero lost scanned stat increments');
  assert.equal(finalStats.flagged, 4, 'Zero lost flagged stat increments');
  assert.equal(finalStats.deleted, 2, 'Zero lost deleted stat increments');

  // Verify logs and offenderHistory preserved all 6 actions
  const finalLogs = store.logs as Array<{ id: string }>;
  const finalHistory = store.offenderHistory as Array<{ id: string }>;
  assert.equal(finalLogs.length, 6, 'All 6 log entries must be preserved');
  assert.equal(finalHistory.length, 6, 'All 6 offenderHistory entries must be preserved');

  // Verify settings, whitelist, and selfAccounts edits survived concurrent poll
  const finalSettings = store.settings as {
    unfriendlyThreshold: number;
    language: string;
    whitelistUsers: string[];
  };
  assert.equal(finalSettings.unfriendlyThreshold, 0.83);
  assert.equal(finalSettings.language, 'en');
  assert.ok(finalSettings.whitelistUsers.includes('VipFriend'));
  assert.equal((store.selfAccounts as { x?: { name?: string } }).x?.name, 'MyXHandle');

  // Verify inFlightItemKeys cleaned up completely in finally (subsequent scan on same item is not skipped)
  const followUpScan = await sendMessage({
    type: 'SCAN_SINGLE_COMMENT',
    id: 'existing_scan_1',
    platform: 'weibo',
  });
  assert.equal(followUpScan.ok, true);
  assert.equal(followUpScan.skipped, undefined, 'inFlightItemKeys must be released in finally');
});

test('stale heartbeat lease (service worker termination) recovers automatically on next alarm in session and local fallback storage', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();

  for (const useSession of [true, false]) {
    let platformFetches = 0;
    const { sendMessage, store, sessionStore, triggerAlarm } = bootBackgroundSandbox(files, {
      enableSessionStorage: useSession,
      enableNavigatorLocks: true,
      fetchHandler: async (url) => {
        if (url.includes('weibo.com/ajax/message/cmt')) {
          platformFetches += 1;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: 1,
              data: {
                comments: [
                  {
                    idstr: `recovered_${useSession ? 'session' : 'local'}`,
                    text_raw: '恢复后拉取评论',
                    created_at: nowIso,
                    user: { idstr: 'ru_1', screen_name: 'RecoveredUser' },
                    status: { idstr: 'rp1', mblogid: 'MRec', text_raw: '原博' },
                  },
                ],
              },
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
      },
    });

    await sendMessage({
      type: 'UPDATE_SETTINGS',
      settings: {
        enabled: true,
        platforms: {
          weibo: { enabled: true, mode: 'spare' },
          x: { enabled: false, mode: 'spare' },
          jike: { enabled: false, mode: 'spare' },
          threads: { enabled: false, mode: 'spare' },
        },
      },
    });

    // Seed a stale expired lease from a terminated service worker
    const staleLease = {
      ownerId: 'crashed_sw_owner',
      acquiredAt: Date.now() - 120_000,
      heartbeatAt: Date.now() - 90_000,
      expiresAt: Date.now() - 1_000,
      pendingRerun: false,
      pendingRerunAutoScan: false,
    };
    if (useSession) {
      sessionStore.pollLease = staleLease;
    } else {
      store.pollLease = staleLease;
    }

    await triggerAlarm('MULTI_PLATFORM_GUARD_POLL');
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(
      platformFetches,
      1,
      `Next alarm must recover stale lease and execute poll (session=${String(useSession)})`,
    );
    const queue = store.queue as Array<{ id: string }>;
    assert.equal(queue.length, 1);
    assert.equal(queue[0].id, `recovered_${useSession ? 'session' : 'local'}`);
    if (useSession) {
      assert.equal(sessionStore.pollLease, undefined, 'Session pollLease must be released');
    } else {
      assert.equal(store.pollLease, undefined, 'Local fallback pollLease must be released');
    }
  }
});

test('instrumentation verifies zero fetch/sleep calls inside withStateMutation and commit lock durations stay under 20ms', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();
  let stateLockDepth = 0;
  let fetchesInsideLock = 0;
  let sleepsInsideLock = 0;
  const commitDurationsMs: number[] = [];

  const { sendMessage, store } = bootBackgroundSandbox(files, {
    enableSessionStorage: true,
    enableNavigatorLocks: true,
    onLockEnter: (name) => {
      if (name === 'troller_breaker_state_mutation') stateLockDepth += 1;
    },
    onLockExit: (name, durationMs) => {
      if (name === 'troller_breaker_state_mutation') {
        stateLockDepth -= 1;
        commitDurationsMs.push(durationMs);
      }
    },
    onFetchStart: () => {
      if (stateLockDepth > 0) fetchesInsideLock += 1;
    },
    onSleepStart: () => {
      if (stateLockDepth > 0) sleepsInsideLock += 1;
    },
    fetchHandler: async (url) => {
      if (url.includes('weibo.com/ajax/message/cmt')) {
        await new Promise((r) => setTimeout(r, 25));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: 1,
            data: {
              comments: Array.from({ length: 4 }, (_, i) => ({
                idstr: `inst_${i + 1}`,
                text_raw: `检测评论 #${i + 1}`,
                created_at: nowIso,
                user: { idstr: `iu_${i + 1}`, screen_name: `InstUser_${i + 1}` },
                status: { idstr: 'ip1', mblogid: 'MInst', text_raw: '原博' },
              })),
            },
          }),
        };
      }
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        await new Promise((r) => setTimeout(r, 25));
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        await new Promise((r) => setTimeout(r, 25));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.88, confidence: 0.92 },
              unfriendly_category: { choice: 'provocation', confidence: 0.9, probabilities: { provocation: 0.9 } },
              hostility_level: { score: 2.5, confidence: 0.9, probabilities: { '2': 0.5, '3': 0.5 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    },
  });

  await sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: {
      enabled: true,
      apiKey: 'inst-key',
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: {
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: 'gemini-decision-2',
            apiKey: 'inst-key',
          },
          openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', apiKey: '' },
          jev: { baseUrl: 'https://api.typesafe.ai/v1', model: 'jev-latest', apiKey: '' },
        },
      },
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'spare' },
        jike: { enabled: false, mode: 'spare' },
        threads: { enabled: false, mode: 'spare' },
      },
    },
  });

  await sendMessage({ type: 'RUN_NOW' });
  await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: (store.queue as Array<{ id: string; platform: string }>).map((q) => ({
      id: q.id,
      platform: q.platform,
    })),
  });
  await sendMessage({ type: 'ADD_WHITELIST_USER', identifier: 'SafeUser' });
  await sendMessage({ type: 'CLEAR_LOGS' });
  await sendMessage({ type: 'CLEAR_OFFENDER_HISTORY', all: true });

  assert.ok(commitDurationsMs.length >= 6, `Expected serialized commits to be recorded, got ${commitDurationsMs.length}`);
  assert.equal(fetchesInsideLock, 0, 'Zero network fetch calls may run inside withStateMutation');
  assert.equal(sleepsInsideLock, 0, 'Zero sleep/setTimeout delays may run inside withStateMutation');
  const maxCommitMs = Math.max(...commitDurationsMs);
  assert.ok(
    maxCommitMs < 20,
    `Expected all withStateMutation commit lock durations < 20ms, got max=${maxCommitMs.toFixed(2)}ms`,
  );
});

function buildMaxSizeDataset() {
  const nowIso = new Date().toISOString();
  const platforms = ['weibo', 'x', 'jike', 'threads'] as const;
  const queue = Array.from({ length: 250 }, (_, i) => ({
    id: `q_${i + 1}`,
    platform: platforms[i % 4],
    authorName: `User_${i % 40}`,
    authorUid: `uid_${i % 40}`,
    text: `Comment body #${i + 1} with enough realistic text to approximate production storage payloads.`,
    postExcerpt: `Original post excerpt #${i % 20} for context evaluation.`,
    createdAt: nowIso,
    status: i % 5 === 0 ? 'dry_run_flagged' : i % 3 === 0 ? 'pending' : 'kept',
    decision: {
      isUnfriendlyProb: i % 5 === 0 ? 0.89 : 0.15,
      category: i % 5 === 0 ? 'provocation' : 'friendly',
      hostilityScore: i % 5 === 0 ? 2.4 : 0.2,
      evaluatedAt: nowIso,
    },
  }));
  const logs = Array.from({ length: 300 }, (_, i) => ({
    id: `l_${i + 1}`,
    platform: platforms[i % 4],
    authorName: `LogUser_${i % 50}`,
    authorUid: `luid_${i % 50}`,
    action: i % 4 === 0 ? 'deleted' : i % 4 === 1 ? 'hidden' : i % 4 === 2 ? 'collapsed' : 'dry_run_flagged',
    text: `Audit log comment excerpt #${i + 1} recorded after evaluation.`,
    category: 'provocation',
    isUnfriendlyProb: 0.87,
    hostilityScore: 2.3,
    time: nowIso,
  }));
  const seenIds = Array.from({ length: 1000 }, (_, i) => `${platforms[i % 4]}:seen_${i + 1}`);
  const offenderHistory = Array.from({ length: 2000 }, (_, i) => ({
    id: `off_${i + 1}`,
    platform: platforms[i % 4],
    authorName: `Troll_${i % 60}`,
    authorUid: `tuid_${i % 60}`,
    status: i % 3 === 0 ? 'deleted' : i % 3 === 1 ? 'hidden' : 'dry_run_flagged',
    text: `Hostile remark #${i + 1} recorded in offender history for repeat troll detection.`,
    time: nowIso,
    unfriendlyProb: 0.91,
  }));
  const debugLogs = Array.from({ length: 500 }, (_, i) => ({
    ts: nowIso,
    level: 'info',
    source: 'poll',
    event: `debug.event_${i + 1}`,
    durationMs: 12 + (i % 40),
    detail: { batch: i % 10, count: 20, note: 'sanitized diagnostic payload entry' },
  }));
  return { queue, logs, seenIds, offenderHistory, debugLogs };
}

test('scoped storage reads: lightweight lifecycle hooks and message handlers read only required keys', async () => {
  const files = buildExtensionFiles();
  const readLog: Array<{ keys: string[]; bytes: number }> = [];
  const { sendMessage, store, triggerInstalled, triggerStartup } = bootBackgroundSandbox(files, {
    onStorageGet: (keys, bytes) => readLog.push({ keys, bytes }),
    fetchHandler: async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.12, confidence: 0.95 },
              unfriendly_category: { choice: 'friendly', confidence: 0.95, probabilities: { friendly: 0.95 } },
              hostility_level: { score: 0.1, confidence: 0.95, probabilities: { '0': 0.95 } },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });

  // Allow async sw.wakeup debug check from boot to settle before recording reads.
  await new Promise((r) => setTimeout(r, 10));

  const seeded = buildMaxSizeDataset();
  store.queue = seeded.queue;
  store.logs = seeded.logs;
  store.seenIds = seeded.seenIds;
  store.offenderHistory = seeded.offenderHistory;
  store.debugLogs = seeded.debugLogs;
  store.debugLogCount = seeded.debugLogs.length;
  store.settings = {
    enabled: true,
    apiKey: 'scoped-test-key',
    debugMode: false,
    language: 'en',
    platforms: {
      weibo: { enabled: true, mode: 'spare' },
      x: { enabled: false, mode: 'spare' },
      jike: { enabled: false, mode: 'spare' },
      threads: { enabled: false, mode: 'spare' },
    },
  };
  store.platformAuth = { weibo: true, x: false, jike: false, threads: false };
  store.selfAccounts = { weibo: { uid: '123456', name: 'DemoBlogger' }, x: {}, jike: {}, threads: {} };

  const captureKeys = async (fn: () => Promise<unknown>) => {
    readLog.length = 0;
    await fn();
    return readLog.flatMap((entry) => entry.keys);
  };

  const installedKeys = await captureKeys(() => triggerInstalled({ reason: 'update' }));
  assert.deepEqual(installedKeys, ['settings']);

  const startupKeys = await captureKeys(() => triggerStartup());
  assert.deepEqual(startupKeys, ['settings']);

  const popupKeys = await captureKeys(() => sendMessage({ type: 'GET_POPUP_STATE' }));
  assert.deepEqual(
    [...new Set(popupKeys)].sort(),
    ['jikeAccessToken', 'lastCheckAt', 'lastError', 'logs', 'platformAuth', 'selfAccounts', 'settings', 'stats'],
  );
  for (const forbidden of ['queue', 'seenIds', 'offenderHistory', 'debugLogs']) {
    assert.equal(popupKeys.includes(forbidden), false, `GET_POPUP_STATE must never read ${forbidden}`);
  }

  const xSelfKeys = await captureKeys(() => sendMessage({ type: 'X_SELF_CAPTURED', handle: '@my_x_handle' }));
  assert.deepEqual(xSelfKeys, ['selfAccounts']);

  const updateSettingsKeys = await captureKeys(() =>
    sendMessage({ type: 'UPDATE_SETTINGS', settings: { unfriendlyThreshold: 0.75 } }),
  );
  assert.deepEqual(updateSettingsKeys, ['settings', 'onboardingCompleted']);

  const whitelistKeys = await captureKeys(() =>
    sendMessage({ type: 'ADD_WHITELIST_USER', identifier: '@FriendlyPal' }),
  );
  assert.deepEqual(whitelistKeys, ['settings']);

  const testApiKeys = await captureKeys(() =>
    sendMessage({ type: 'TEST_API_KEY', providerId: 'gemini', apiKey: 'scoped-test-key' }),
  );
  assert.deepEqual(testApiKeys, ['settings']);

  const verifyKeys = await captureKeys(() =>
    sendMessage({
      type: 'VERIFY_CUSTOM_COMMENT',
      platform: 'weibo',
      authorName: 'SomeoneElse',
      text: 'Nice post!',
    }),
  );
  assert.deepEqual(verifyKeys, ['settings', 'selfAccounts']);

  const clearOffenderSingleKeys = await captureKeys(() =>
    sendMessage({ type: 'CLEAR_OFFENDER_HISTORY', platform: 'weibo', authorUid: 'tuid_1' }),
  );
  assert.deepEqual(clearOffenderSingleKeys, ['offenderHistory']);

  const clearOffenderAllKeys = await captureKeys(() =>
    sendMessage({ type: 'CLEAR_OFFENDER_HISTORY', all: true }),
  );
  assert.deepEqual(clearOffenderAllKeys, []);

  const clearLogsKeys = await captureKeys(() => sendMessage({ type: 'CLEAR_LOGS' }));
  assert.deepEqual(clearLogsKeys, []);

  const unknownMsgKeys = await captureKeys(() => sendMessage({ type: 'NO_SUCH_MESSAGE' }));
  assert.deepEqual(unknownMsgKeys, ['settings']);

  // EXPORT_DEBUG_LOGS must still read full state and debugLogs for complete diagnostics.
  const exportKeys = await captureKeys(() => sendMessage({ type: 'EXPORT_DEBUG_LOGS' }));
  assert.ok(exportKeys.includes('debugLogs'), 'EXPORT_DEBUG_LOGS must read debugLogs');
  assert.ok(exportKeys.includes('queue') && exportKeys.includes('seenIds') && exportKeys.includes('offenderHistory'));
});

test('debugLogCount tracking avoids debugLogs reads in GET_STATE and includeTrolls skips offenderHistory & computePotentialTrolls', async () => {
  const files = buildExtensionFiles();
  const readLog: Array<{ keys: string[]; bytes: number }> = [];
  const { sendMessage, store } = bootBackgroundSandbox(files, {
    onStorageGet: (keys, bytes) => readLog.push({ keys, bytes }),
  });

  // Allow async sw.wakeup debug check from boot to settle before seeding legacy state.
  await new Promise((r) => setTimeout(r, 10));

  const seeded = buildMaxSizeDataset();
  store.settings = { enabled: true, debugMode: false, language: 'en' };
  store.offenderHistory = seeded.offenderHistory;
  // Legacy profile: debugLogs exists, debugLogCount is missing.
  store.debugLogs = seeded.debugLogs.slice(0, 42);
  delete store.debugLogCount;

  // First GET_STATE performs one-time fallback read of debugLogs and persists debugLogCount.
  readLog.length = 0;
  const legacyRes = await sendMessage({ type: 'GET_STATE', includeTrolls: false });
  assert.equal(legacyRes.ok, true);
  assert.equal(legacyRes.debugLogCount, 42);
  assert.equal(store.debugLogCount, 42);
  assert.equal('potentialTrolls' in legacyRes, false, 'includeTrolls: false should omit potentialTrolls');
  const firstReadKeys = readLog.flatMap((r) => r.keys);
  assert.equal(firstReadKeys.includes('debugLogs'), true, 'Legacy profile should fallback-read debugLogs once');
  assert.equal(firstReadKeys.includes('offenderHistory'), false, 'includeTrolls: false must not read offenderHistory');

  // Second GET_STATE reads zero debugLogs entries.
  readLog.length = 0;
  const fastRes = await sendMessage({ type: 'GET_STATE', includeTrolls: false });
  assert.equal(fastRes.ok, true);
  assert.equal(fastRes.debugLogCount, 42);
  const secondReadKeys = readLog.flatMap((r) => r.keys);
  assert.equal(secondReadKeys.includes('debugLogs'), false, 'Initialized GET_STATE must not read debugLogs');
  assert.equal(secondReadKeys.includes('debugLogCount'), true);
  assert.equal(secondReadKeys.includes('offenderHistory'), false);

  // Enable debugMode and verify APPEND_DEBUG_LOG + GET_STATE flush updates debugLogCount.
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: true } });
  await sendMessage({ type: 'APPEND_DEBUG_LOG', level: 'info', source: 'ui', event: 'ui.test_entry' });
  const afterAppendRes = await sendMessage({ type: 'GET_STATE', includeTrolls: false });
  assert.equal(afterAppendRes.ok, true);
  assert.equal(typeof store.debugLogCount, 'number');
  assert.equal(store.debugLogCount, (store.debugLogs as unknown[]).length);
  assert.ok((store.debugLogCount as number) >= 43);
  assert.equal(afterAppendRes.debugLogCount, store.debugLogCount);

  // CLEAR_DEBUG_LOGS resets debugLogCount to 0.
  await sendMessage({ type: 'CLEAR_DEBUG_LOGS' });
  assert.equal(store.debugLogCount, 0);
  assert.deepEqual(store.debugLogs, []);

  // Turn off debugMode so GET_STATE does not append msg.handled during read-key verification.
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: false } });
  await new Promise((r) => setTimeout(r, 10));

  // GET_STATE with default includeTrolls (omitted => true) reads offenderHistory and computes potentialTrolls.
  readLog.length = 0;
  const withTrollsRes = await sendMessage({ type: 'GET_STATE' });
  assert.equal(withTrollsRes.ok, true);
  assert.equal(withTrollsRes.debugLogCount, 0);
  assert.ok(Array.isArray(withTrollsRes.potentialTrolls) && withTrollsRes.potentialTrolls.length > 0);
  const trollReadKeys = readLog.flatMap((r) => r.keys);
  assert.equal(trollReadKeys.includes('offenderHistory'), true);
  assert.equal(trollReadKeys.includes('debugLogs'), false);
});

test('popup.js memoizes applyDomI18n and routes normal debug logs through APPEND_DEBUG_LOG', async () => {
  const files = buildExtensionFiles();
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const popupHtml = files.find((f) => f.path === 'popup.html')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;

  const store: Record<string, unknown> = {
    settings: { enabled: true, debugMode: true, language: 'en', apiKey: 'k' },
    stats: { scanned: 5, deleted: 1, hidden: 0, collapsed: 0, flagged: 1, kept: 3 },
    logs: [],
    platformAuth: { weibo: true, x: false, jike: false, threads: false },
    debugLogs: [],
    debugLogCount: 0,
  };

  const makeEl = (id = '') => ({
    id,
    checked: false,
    disabled: false,
    hidden: false,
    textContent: '',
    innerHTML: '',
    className: '',
    dataset: {} as Record<string, string>,
    addEventListener: () => {},
    appendChild: () => {},
  });
  const elements = new Map<string, ReturnType<typeof makeEl>>();
  for (const m of popupHtml.matchAll(/id="([^"]+)"/g)) {
    elements.set(m[1], makeEl(m[1]));
  }

  let applyDomCalls = 0;
  let popupStateMsgCount = 0;
  const routedDebugEvents: string[] = [];
  let directDebugLogsWrites = 0;
  const popupCtx: Record<string, unknown> = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Promise,
    requestAnimationFrame: (cb: () => void) => cb(),
    navigator: { language: 'en-US' },
    window: { addEventListener: () => {} },
    document: {
      title: '',
      documentElement: { lang: 'zh-CN' },
      getElementById: (id: string) => elements.get(id) || makeEl(id),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      createTextNode: (t: string) => ({ textContent: t }),
    },
    chrome: {
      i18n: { getUILanguage: () => 'en-US' },
      storage: {
        local: {
          get: async (keys: string[]) => {
            const out: Record<string, unknown> = {};
            for (const k of keys) if (k in store) out[k] = structuredClone(store[k]);
            return out;
          },
          set: async (patch: Record<string, unknown>) => {
            if ('debugLogs' in patch) directDebugLogsWrites += 1;
            for (const [k, v] of Object.entries(patch)) store[k] = structuredClone(v);
          },
        },
      },
      runtime: {
        getURL: (p: string) => `chrome-extension://test/${p}`,
        sendMessage: async (msg: { type: string; event?: string }) => {
          if (msg.type === 'GET_POPUP_STATE') {
            popupStateMsgCount += 1;
            return {
              ok: true,
              settings: store.settings,
              stats: store.stats,
              logs: [],
              platformAuth: store.platformAuth,
              lastCheckAt: null,
              lastError: null,
            };
          }
          if (msg.type === 'APPEND_DEBUG_LOG' && msg.event) {
            routedDebugEvents.push(msg.event);
          }
          return { ok: true };
        },
      },
      tabs: { create: () => {} },
    },
  };
  popupCtx.globalThis = popupCtx;
  const ctx = vm.createContext(popupCtx);
  vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
  const origApply = (ctx.CG_I18N as { applyDomI18n: (lang: string, doc?: unknown) => void }).applyDomI18n;
  (ctx.CG_I18N as { applyDomI18n: (lang: string, doc?: unknown) => void }).applyDomI18n = (
    lang: string,
    doc?: unknown,
  ) => {
    applyDomCalls += 1;
    return origApply(lang, doc);
  };

  vm.runInContext(popupJs, ctx, { filename: 'popup.js' });
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(popupStateMsgCount, 1);
  // Boot ran applyDomI18n once; cache render + GET_POPUP_STATE sync had unchanged locale => 0 extra passes.
  assert.equal(applyDomCalls, 1, `Expected 1 applyDomI18n call on unchanged locale, got ${applyDomCalls}`);
  assert.equal(directDebugLogsWrites, 0, 'popup.js must not directly overwrite debugLogs');
  assert.ok(routedDebugEvents.includes('popup.boot'), 'popup.boot must route through APPEND_DEBUG_LOG');
  assert.ok(routedDebugEvents.includes('popup.open'), 'popup.open must route through APPEND_DEBUG_LOG');

  // Changing language triggers applyDomI18n once more.
  (ctx.renderStatePayload as (p: Record<string, unknown>) => void)({
    settings: { ...(store.settings as Record<string, unknown>), language: 'ja' },
    stats: store.stats,
    logs: [],
    platformAuth: store.platformAuth,
  });
  assert.equal(applyDomCalls, 2);
  // Repeating with same 'ja' locale runs 0 additional passes.
  (ctx.renderStatePayload as (p: Record<string, unknown>) => void)({
    settings: { ...(store.settings as Record<string, unknown>), language: 'ja' },
    stats: store.stats,
    logs: [],
    platformAuth: store.platformAuth,
  });
  assert.equal(applyDomCalls, 2);
});

test('options.js memoizes applyDomI18n, renders only active tab on refreshState, and lazily renders dirty tabs on switchPage and language change', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, store } = bootBackgroundSandbox(files);
  const seeded = buildMaxSizeDataset();
  store.settings = { enabled: true, language: 'en', debugMode: false, apiKey: 'opt-key' };
  store.queue = seeded.queue.slice(0, 15);
  store.logs = seeded.logs.slice(0, 10);
  store.offenderHistory = seeded.offenderHistory.slice(0, 40);
  store.debugLogCount = 17;

  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;

  type StubEl = {
    id: string;
    value: string;
    checked: boolean;
    disabled: boolean;
    hidden: boolean;
    textContent: string;
    innerHTML: string;
    className: string;
    style: Record<string, string>;
    dataset: Record<string, string>;
    classList: { add: (...c: string[]) => void; remove: (...c: string[]) => void; toggle: (c: string, f?: boolean) => void };
    listeners: Record<string, Array<(ev: Record<string, unknown>) => unknown>>;
    addEventListener: (ev: string, fn: (ev: Record<string, unknown>) => unknown) => void;
    appendChild: (child: unknown) => void;
    querySelectorAll: () => StubEl[];
    querySelector: () => StubEl | null;
    getAttribute: (name: string) => string | null;
    setAttribute: (name: string, val: string) => void;
  };
  const makeEl = (id = ''): StubEl => {
    const attrs: Record<string, string> = {};
    const el: StubEl = {
      id,
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      textContent: '',
      innerHTML: '',
      className: '',
      style: {},
      dataset: {},
      listeners: {},
      classList: { add: () => {}, remove: () => {}, toggle: () => {} },
      addEventListener: (ev, fn) => {
        if (!el.listeners[ev]) el.listeners[ev] = [];
        el.listeners[ev].push(fn);
      },
      appendChild: () => {},
      querySelectorAll: () => [],
      querySelector: () => null,
      getAttribute: (n) => (n in attrs ? attrs[n] : null),
      setAttribute: (n, v) => {
        attrs[n] = v;
      },
    };
    return el;
  };

  const elements = new Map<string, StubEl>();
  for (const m of optionsHtml.matchAll(/id="([^"]+)"/g)) {
    elements.set(m[1], makeEl(m[1]));
  }

  let applyDomCalls = 0;
  const sentGetStateMessages: Array<Record<string, unknown>> = [];
  const optionsCtx: Record<string, unknown> = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    URL,
    Blob,
    Promise,
    Set,
    Map,
    navigator: { language: 'en-US' },
    location: { hash: '#queue' },
    history: {
      replaceState: (_s: unknown, _t: string, url: string) => {
        (optionsCtx.location as { hash: string }).hash = url;
      },
    },
    confirm: () => true,
    document: {
      title: '',
      documentElement: { lang: 'zh-CN' },
      getElementById: (id: string) => elements.get(id) || makeEl(id),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      createTextNode: (t: string) => ({ textContent: t }),
    },
    chrome: {
      i18n: { getUILanguage: () => 'en-US' },
      permissions: { contains: async () => true, request: async () => true },
      runtime: {
        sendMessage: async (msg: Record<string, unknown>) => {
          if (msg.type === 'GET_STATE') sentGetStateMessages.push(msg);
          return sendMessage(msg);
        },
      },
    },
  };
  optionsCtx.globalThis = optionsCtx;
  const ctx = vm.createContext(optionsCtx);
  vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
  const origApply = (ctx.CG_I18N as { applyDomI18n: (lang: string, doc?: unknown) => void }).applyDomI18n;
  (ctx.CG_I18N as { applyDomI18n: (lang: string, doc?: unknown) => void }).applyDomI18n = (
    lang: string,
    doc?: unknown,
  ) => {
    applyDomCalls += 1;
    return origApply(lang, doc);
  };

  // Instrument renderers after options.js defines them by wrapping before boot calls would be complex,
  // so run options.js first, await initial refreshState, then wrap renderers to count exact calls.
  vm.runInContext(optionsJs, ctx, { filename: 'options.js' });
  await new Promise((r) => setTimeout(r, 30));

  // Initial boot ran applyLanguage('auto') => 'en' (1 call), then refreshState got language:'en' => 0 extra passes.
  assert.equal(applyDomCalls, 1, `Expected 1 applyDomI18n pass on boot, got ${applyDomCalls}`);
  assert.equal(sentGetStateMessages.length, 1);
  assert.equal(sentGetStateMessages[0].includeTrolls, false, 'Initial refreshState on #queue should pass includeTrolls: false');
  assert.ok(elements.get('debugLogCountHint')!.textContent.includes('17'));

  // Wrap renderers in VM context to count exact invocations.
  vm.runInContext(
    `
    globalThis.__renderCounts = { sidebar: 0, queue: 0, trolls: 0, logs: 0, settings: 0 };
    const _origSidebar = renderSidebarAndKpis;
    renderSidebarAndKpis = function (...a) { globalThis.__renderCounts.sidebar += 1; return _origSidebar.apply(this, a); };
    const _origQueue = renderQueue;
    renderQueue = function (...a) { globalThis.__renderCounts.queue += 1; return _origQueue.apply(this, a); };
    const _origTrolls = renderTrolls;
    renderTrolls = function (...a) { globalThis.__renderCounts.trolls += 1; return _origTrolls.apply(this, a); };
    const _origLogs = renderLogs;
    renderLogs = function (...a) { globalThis.__renderCounts.logs += 1; return _origLogs.apply(this, a); };
    const _origSettings = hydrateSettingsForm;
    hydrateSettingsForm = function (...a) { globalThis.__renderCounts.settings += 1; return _origSettings.apply(this, a); };
    `,
    ctx,
  );
  const counts = ctx.__renderCounts as Record<string, number>;

  // 1) refreshState on active #queue with unchanged locale: 0 applyDomI18n passes, only sidebar + queue render.
  store.debugLogCount = 29;
  await (ctx.refreshState as () => Promise<void>)();
  assert.equal(applyDomCalls, 1, 'refreshState with unchanged locale must run 0 applyDomI18n passes');
  assert.deepEqual({ ...counts }, { sidebar: 1, queue: 1, trolls: 0, logs: 0, settings: 0 });
  assert.ok(elements.get('debugLogCountHint')!.textContent.includes('29'), 'Dynamic debugLogCountHint must still update');

  // 2) Switching to dirty logs tab renders logs immediately and clears dirty flag.
  await (ctx.switchPage as (p: string) => unknown)('logs');
  assert.deepEqual({ ...counts }, { sidebar: 1, queue: 1, trolls: 0, logs: 1, settings: 0 });
  // Switching back to clean queue and clean logs renders nothing.
  await (ctx.switchPage as (p: string) => unknown)('queue');
  await (ctx.switchPage as (p: string) => unknown)('logs');
  assert.deepEqual({ ...counts }, { sidebar: 1, queue: 1, trolls: 0, logs: 1, settings: 0 });

  // 3) Switching to trolls fetches GET_STATE({ includeTrolls: true }) and renders trolls.
  await (ctx.switchPage as (p: string) => Promise<void>)('trolls');
  const lastGetState = sentGetStateMessages[sentGetStateMessages.length - 1];
  assert.equal(lastGetState.includeTrolls, true, 'Switching to trolls must request includeTrolls: true');
  assert.equal(counts.trolls, 1);

  // 4) Switching language via languageSelect updates active tab and marks hidden tabs dirty.
  await (ctx.switchPage as (p: string) => unknown)('settings');
  assert.equal(counts.settings, 1);
  const langSelect = elements.get('languageSelect')!;
  langSelect.value = 'zh';
  for (const fn of langSelect.listeners.change || []) {
    await fn({ target: langSelect });
  }
  assert.equal(applyDomCalls, 2, 'Changing language must run applyDomI18n once');
  assert.equal(counts.settings, 2, 'Active settings tab re-rendered in new language');
  assert.equal(counts.queue, 1, 'Hidden queue tab should stay deferred until opened');
  await (ctx.switchPage as (p: string) => unknown)('queue');
  assert.equal(counts.queue, 2, 'Hidden queue tab re-rendered in new language upon opening');

  // 5) Switching language via obLangSelect updates active tab and marks hidden tabs dirty.
  const obLangSelect = elements.get('obLangSelect')!;
  obLangSelect.value = 'ja';
  for (const fn of obLangSelect.listeners.change || []) {
    await fn({ target: obLangSelect });
  }
  assert.equal(applyDomCalls, 3);
  assert.equal(counts.queue, 3, 'Active queue tab updated immediately on obLangSelect change');
  assert.equal(obLangSelect.value, 'ja', 'obLangSelect should reflect the newly selected locale');
  await (ctx.switchPage as (p: string) => unknown)('logs');
  assert.equal(counts.logs, 2, 'Hidden logs tab re-rendered in new language upon opening');
});

test('benchmark on max-size dataset (250 queue, 300 logs, 1000 seenIds, 2000 offenderHistory, 500 debugLogs) shows major reductions in storage bytes and latency', async () => {
  const files = buildExtensionFiles();
  let bytesRead = 0;
  const { sendMessage, store } = bootBackgroundSandbox(files, {
    onStorageGet: (_keys, bytes) => {
      bytesRead += bytes;
    },
  });

  const seeded = buildMaxSizeDataset();
  store.settings = {
    enabled: true,
    debugMode: false,
    language: 'en',
    apiKey: 'bench-key',
    platforms: {
      weibo: { enabled: true, mode: 'spare' },
      x: { enabled: false, mode: 'spare' },
      jike: { enabled: false, mode: 'spare' },
      threads: { enabled: false, mode: 'spare' },
    },
  };
  store.queue = seeded.queue;
  store.logs = seeded.logs;
  store.seenIds = seeded.seenIds;
  store.offenderHistory = seeded.offenderHistory;
  store.debugLogs = seeded.debugLogs;
  store.debugLogCount = seeded.debugLogs.length;
  store.stats = { scanned: 250, deleted: 60, hidden: 20, collapsed: 10, flagged: 50, kept: 110 };
  store.platformAuth = { weibo: true, x: false, jike: false, threads: false };
  store.selfAccounts = { weibo: { uid: '123456', name: 'DemoBlogger' }, x: {}, jike: {}, threads: {} };

  // Baseline full 15-key + debugLogs byte size
  const all15Bytes = Buffer.byteLength(
    JSON.stringify({
      settings: store.settings,
      seenIds: store.seenIds,
      queue: store.queue,
      logs: store.logs,
      offenderHistory: store.offenderHistory,
      stats: store.stats,
      lastCheckAt: null,
      lastError: null,
      platformErrors: {},
      platformAuth: store.platformAuth,
      selfAccounts: store.selfAccounts,
      jikeAccessToken: '',
      jikeRefreshToken: '',
      baselineInitialized: true,
      onboardingCompleted: true,
    }),
    'utf8',
  );
  const all15PlusDebugBytes =
    all15Bytes + Buffer.byteLength(JSON.stringify({ debugLogs: store.debugLogs }), 'utf8');

  bytesRead = 0;
  const popupStart = performance.now();
  const popupRes = await sendMessage({ type: 'GET_POPUP_STATE' });
  const popupMs = performance.now() - popupStart;
  const popupBytes = bytesRead;
  assert.equal(popupRes.ok, true);

  bytesRead = 0;
  const stateStart = performance.now();
  const stateRes = await sendMessage({ type: 'GET_STATE', includeTrolls: false });
  const stateMs = performance.now() - stateStart;
  const stateNoTrollsBytes = bytesRead;
  assert.equal(stateRes.ok, true);

  bytesRead = 0;
  const stateTrollsStart = performance.now();
  const stateTrollsRes = await sendMessage({ type: 'GET_STATE', includeTrolls: true });
  const stateTrollsMs = performance.now() - stateTrollsStart;
  const stateWithTrollsBytes = bytesRead;
  assert.equal(stateTrollsRes.ok, true);

  console.log(
    `[benchmark:max-dataset] baseline15=${all15Bytes}B baseline15+debug=${all15PlusDebugBytes}B | ` +
      `GET_POPUP_STATE=${popupBytes}B (${popupMs.toFixed(2)}ms, -${(((all15Bytes - popupBytes) / all15Bytes) * 100).toFixed(1)}%) | ` +
      `GET_STATE(noTrolls)=${stateNoTrollsBytes}B (${stateMs.toFixed(2)}ms, -${(((all15PlusDebugBytes - stateNoTrollsBytes) / all15PlusDebugBytes) * 100).toFixed(1)}%) | ` +
      `GET_STATE(withTrolls)=${stateWithTrollsBytes}B (${stateTrollsMs.toFixed(2)}ms, -${(((all15PlusDebugBytes - stateWithTrollsBytes) / all15PlusDebugBytes) * 100).toFixed(1)}%)`,
  );

  assert.ok(popupBytes < all15Bytes * 0.25, `Expected GET_POPUP_STATE bytes (${popupBytes}) < 25% of baseline (${all15Bytes})`);
  assert.ok(
    stateNoTrollsBytes < all15PlusDebugBytes * 0.35,
    `Expected GET_STATE(includeTrolls:false) bytes (${stateNoTrollsBytes}) < 35% of baseline (${all15PlusDebugBytes})`,
  );
  assert.ok(
    stateWithTrollsBytes < all15PlusDebugBytes,
    `Expected GET_STATE(includeTrolls:true) bytes (${stateWithTrollsBytes}) < baseline (${all15PlusDebugBytes})`,
  );
  assert.ok(popupMs < 500, `Expected GET_POPUP_STATE latency (${popupMs.toFixed(2)}ms) well below 2500ms timeout`);
});

test('worker hot loops: prebuilt whitelist Set, computePotentialTrolls 2000x200 benchmark, in-place recordOffenderHit, and indexed ENFORCE_COMMENTS_BATCH', async () => {
  const files = buildExtensionFiles();
  const bg = bootBackgroundSandbox(files);
  const { sandbox: ctx, sendMessage, store } = bg;

  // 1) Verify buildWhitelistSet, isWhitelisted, and computePotentialTrolls on 2,000 history x 200 whitelist
  const whitelistUsers = Array.from({ length: 200 }, (_, i) => ` @VIP_${i} `);
  const offenderHistory = Array.from({ length: 2000 }, (_, i) => {
    const isVip = i % 10 === 0;
    const idx = isVip ? (i / 10) % 200 : i % 250;
    return {
      id: `h_${i}`,
      platform: i % 2 === 0 ? 'weibo' : 'x',
      authorName: isVip ? `VIP_${idx}` : `BadActor_${idx}`,
      authorUid: isVip ? `vip_uid_${idx}` : `bad_uid_${idx}`,
      status: i % 3 === 0 ? 'deleted' : 'hidden',
      text: `offense text #${i}`,
      time: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
      unfriendlyProb: 0.92,
    };
  });

  const naiveStart = performance.now();
  let naiveHits = 0;
  for (const rec of offenderHistory) {
    const list = whitelistUsers.map((u) => String(u).trim().replace(/^@/, '').toLowerCase()).filter(Boolean);
    const name = String(rec.authorName || '').trim().replace(/^@/, '').toLowerCase();
    const uid = String(rec.authorUid || '').trim().toLowerCase();
    if (list.includes(name) || (uid && list.includes(uid))) naiveHits += 1;
  }
  const naiveMs = performance.now() - naiveStart;

  const optStart = performance.now();
  const trolls = (
    ctx.computePotentialTrolls as (
      h: unknown[],
      s: Record<string, unknown>,
      sa: Record<string, unknown>,
    ) => Array<{ authorName: string; hitCount: number }>
  )(offenderHistory, { whitelistUsers, autoWhitelistSelf: true }, {});
  const optMs = performance.now() - optStart;

  console.log(
    `[benchmark:worker.computePotentialTrolls] 2000x200 naiveWhitelistOnly=${naiveMs.toFixed(2)}ms | computePotentialTrolls=${optMs.toFixed(2)}ms | speedup=${(naiveMs / Math.max(optMs, 0.01)).toFixed(1)}x`,
  );

  assert.equal(naiveHits, 200);
  assert.ok(trolls.length > 0);
  assert.equal(
    trolls.some((t) => t.authorName.startsWith('VIP_')),
    false,
    'Whitelisted users must be excluded from computePotentialTrolls',
  );
  assert.ok(
    optMs < naiveMs,
    `Expected computePotentialTrolls (${optMs.toFixed(2)}ms) to be faster than naive O(H*W) scan (${naiveMs.toFixed(2)}ms)`,
  );

  // Verify isWhitelisted accepts both array and prebuilt Set
  const wlSet = (ctx.buildWhitelistSet as (u: string[]) => Set<string>)(whitelistUsers);
  assert.equal((ctx.isWhitelisted as (c: unknown, w: unknown) => boolean)({ authorName: '@vip_5', authorUid: '' }, wlSet), true);
  assert.equal((ctx.isWhitelisted as (c: unknown, w: unknown) => boolean)({ authorName: 'vip_5', authorUid: '' }, whitelistUsers), true);
  assert.equal((ctx.isWhitelisted as (c: unknown, w: unknown) => boolean)({ authorName: 'Unknown', authorUid: '' }, wlSet), false);

  // Verify evaluatePolicy respects { skipWhitelistCheck: true } and default 4-arg call
  const decision = { isUnfriendlyProb: 0.95, category: 'insult_abuse', hostilityScore: 2.5 };
  const settings = {
    whitelistUsers: ['@vip_5'],
    unfriendlyThreshold: 0.72,
    minHostilityScore: 1.25,
    targetCategories: ['insult_abuse'],
    platforms: { weibo: { enabled: true, mode: 'auto' } },
  };
  const evalPolicy = ctx.evaluatePolicy as (
    c: unknown,
    d: unknown,
    s: unknown,
    sa: unknown,
    hint?: unknown,
  ) => { actionStatus: string };
  assert.equal(evalPolicy({ platform: 'weibo', authorName: 'vip_5', authorUid: '' }, decision, settings, {}).actionStatus, 'whitelisted');
  assert.equal(
    evalPolicy({ platform: 'weibo', authorName: 'vip_5', authorUid: '' }, decision, settings, {}, { skipWhitelistCheck: true }).actionStatus,
    'deleted',
  );

  // 2) Verify recordOffenderHit mutates in place, deduplicates, and caps at 2000
  const historyRef = Array.from({ length: 2000 }, (_, i) => ({
    id: `old_${i}`,
    platform: 'weibo',
    authorName: `User_${i}`,
    authorUid: `${i}`,
    status: 'deleted',
    text: `old ${i}`,
    time: '2026-01-01T00:00:00.000Z',
    unfriendlyProb: 0.85,
  }));
  const recordHit = ctx.recordOffenderHit as (h: unknown[], i: unknown, s: string, d: unknown) => unknown[];
  const afterDup = recordHit(
    historyRef,
    { id: 'old_500', platform: 'weibo', authorName: 'User_500', authorUid: '500', text: 'updated 500' },
    'deleted',
    { isUnfriendlyProb: 0.99, evaluatedAt: '2026-02-01T00:00:00.000Z' },
  );
  assert.equal(afterDup, historyRef, 'recordOffenderHit should mutate the history array in place');
  assert.equal(afterDup.length, 2000);
  assert.equal((afterDup[0] as { id: string; text: string }).id, 'old_500');
  assert.equal((afterDup[0] as { id: string; text: string }).text, 'updated 500');
  assert.equal(afterDup.filter((h) => (h as { id: string }).id === 'old_500').length, 1);

  const afterNew = recordHit(
    historyRef,
    { id: 'brand_new', platform: 'x', authorName: 'NewTroll', authorUid: 'n1', text: 'new hit' },
    'hidden',
    { isUnfriendlyProb: 0.94, evaluatedAt: '2026-02-02T00:00:00.000Z' },
  );
  assert.equal(afterNew, historyRef);
  assert.equal(afterNew.length, 2000, 'recordOffenderHit must cap length at 2000');
  assert.equal((afterNew[0] as { id: string }).id, 'brand_new');

  // Verify recordOffenderHitsBatch matches sequential recordOffenderHit order & dedup
  const recordBatch = ctx.recordOffenderHitsBatch as (h: unknown[], hits: unknown[]) => Array<{ id: string; text: string }>;
  const baseA = [
    { id: 'k1', platform: 'weibo', authorName: 'A', authorUid: '1', status: 'deleted', text: 'old1', time: '2026-01-01T00:00:00.000Z', unfriendlyProb: 0.8 },
    { id: 'k2', platform: 'weibo', authorName: 'B', authorUid: '2', status: 'deleted', text: 'old2', time: '2026-01-01T00:00:00.000Z', unfriendlyProb: 0.8 },
  ];
  const batchHits = [
    { item: { id: 'k1', platform: 'weibo', authorName: 'A', authorUid: '1', text: 'first' }, status: 'deleted', decision: { isUnfriendlyProb: 0.9 } },
    { item: { id: 'k3', platform: 'x', authorName: 'C', authorUid: '3', text: 'third' }, status: 'hidden', decision: { isUnfriendlyProb: 0.91 } },
    { item: { id: 'k1', platform: 'weibo', authorName: 'A', authorUid: '1', text: 'latest' }, status: 'deleted', decision: { isUnfriendlyProb: 0.95 } },
  ];
  const batchOut = recordBatch(baseA, batchHits);
  assert.deepEqual(
    Array.from(batchOut, (x) => `${x.id}:${x.text}`),
    ['k1:latest', 'k3:third', 'k2:old2'],
  );

  // 3) Verify ENFORCE_COMMENTS_BATCH indexed lookup works with both platform+id and id-only fallback
  const enforcedIds: string[] = [];
  ctx.enforceCommentAction = async (item: { platform: string; id: string }) => {
    enforcedIds.push(`${item.platform}:${item.id}`);
    return item.platform === 'x' ? 'hidden' : 'deleted';
  };
  store.queue = [
    { id: 'q1', platform: 'weibo', authorName: 'u1', authorUid: '1', text: 'bad 1', status: 'pending', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'q2', platform: 'x', authorName: 'u2', authorUid: '2', text: 'bad 2', status: 'dry_run_flagged', createdAt: '2026-01-01T00:00:01.000Z' },
    { id: 'q3', platform: 'weibo', authorName: 'u3', authorUid: '3', text: 'already done', status: 'deleted', createdAt: '2026-01-01T00:00:02.000Z' },
  ];
  const batchRes = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [
      { platform: 'weibo', id: 'q1' },
      { id: 'q2' }, // omitted platform -> id fallback
      { platform: 'weibo', id: 'q3' }, // already deleted -> skipped
    ],
  });
  assert.equal(batchRes.ok, true);
  assert.equal(batchRes.deletedCount, 1);
  assert.equal(batchRes.hiddenCount, 1);
  assert.deepEqual(enforcedIds.sort(), ['weibo:q1', 'x:q2']);
});

test('options.js updates queue selection in place without recreating queueList nodes, debounces search inputs, and paginates 300 logs', async () => {
  const files = buildExtensionFiles();
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;

  type RichStubEl = {
    tagName: string;
    id: string;
    type: string;
    value: string;
    checked: boolean;
    disabled: boolean;
    hidden: boolean;
    textContent: string;
    innerHTML: string;
    className: string;
    style: Record<string, string>;
    dataset: Record<string, string>;
    children: RichStubEl[];
    classSet: Set<string>;
    classList: {
      add: (...cls: string[]) => void;
      remove: (...cls: string[]) => void;
      toggle: (cls: string, force?: boolean) => boolean;
      contains: (cls: string) => boolean;
    };
    listeners: Record<string, Array<(ev: Record<string, unknown>) => unknown>>;
    addEventListener: (ev: string, fn: (ev: Record<string, unknown>) => unknown) => void;
    appendChild: (child: RichStubEl | { isFragment?: boolean; children?: RichStubEl[] }) => unknown;
    querySelectorAll: (sel: string) => RichStubEl[];
    querySelector: (sel: string) => RichStubEl | null;
    getAttribute: (name: string) => string | null;
    setAttribute: (name: string, val: string) => void;
  };

  let fragmentCreateCount = 0;
  const makeEl = (tag = 'div', id = ''): RichStubEl => {
    const attrs: Record<string, string> = {};
    const classSet = new Set<string>();
    const el: RichStubEl = {
      tagName: tag.toUpperCase(),
      id,
      type: '',
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      textContent: '',
      _innerHTML: '',
      get innerHTML() {
        return (this as unknown as { _innerHTML: string })._innerHTML;
      },
      set innerHTML(v: string) {
        (this as unknown as { _innerHTML: string })._innerHTML = v;
        if (v === '') {
          el.children.length = 0;
        }
      },
      get className() {
        return Array.from(classSet).join(' ');
      },
      set className(v: string) {
        classSet.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classSet.add(c);
      },
      style: {},
      dataset: {},
      children: [],
      classSet,
      classList: {
        add: (...cls) => cls.forEach((c) => classSet.add(c)),
        remove: (...cls) => cls.forEach((c) => classSet.delete(c)),
        toggle: (cls, force) => {
          const next = force === undefined ? !classSet.has(cls) : Boolean(force);
          if (next) classSet.add(cls);
          else classSet.delete(cls);
          return next;
        },
        contains: (cls) => classSet.has(cls),
      },
      listeners: {},
      addEventListener: (ev, fn) => {
        if (!el.listeners[ev]) el.listeners[ev] = [];
        el.listeners[ev].push(fn);
      },
      appendChild: (child) => {
        if (child && 'isFragment' in child && child.isFragment && Array.isArray(child.children)) {
          for (const c of child.children) el.children.push(c);
          child.children.length = 0;
        } else if (child) {
          el.children.push(child as RichStubEl);
        }
        return child;
      },
      querySelectorAll: (sel: string) => {
        const matched: RichStubEl[] = [];
        const visit = (node: RichStubEl) => {
          for (const ch of node.children) {
            if (sel === 'li[data-item-key]' && ch.tagName === 'LI' && ch.getAttribute('data-item-key')) {
              matched.push(ch);
            } else if (sel === '.row-checkbox' && ch.classList.contains('row-checkbox')) {
              matched.push(ch);
            }
            visit(ch);
          }
        };
        visit(el);
        return matched;
      },
      querySelector: (sel: string) => el.querySelectorAll(sel)[0] || null,
      getAttribute: (n) => (n in attrs ? attrs[n] : null),
      setAttribute: (n, v) => {
        attrs[n] = v;
      },
    } as RichStubEl & { _innerHTML: string };
    return el;
  };

  const elements = new Map<string, RichStubEl>();
  for (const m of optionsHtml.matchAll(/id="([^"]+)"/g)) {
    elements.set(m[1], makeEl('div', m[1]));
  }

  const queueItems = [
    {
      id: 'c1',
      platform: 'weibo',
      authorName: 'TrollOne',
      authorUid: '101',
      text: 'bad comment 1',
      status: 'dry_run_flagged',
      createdAt: '2026-01-01T00:00:01.000Z',
      decision: { isUnfriendlyProb: 0.91, category: 'insult_abuse', hostilityScore: 2.3, latencyMs: 42 },
    },
    {
      id: 'c2',
      platform: 'x',
      authorName: 'FriendlyUser',
      authorUid: '102',
      text: 'nice post!',
      status: 'kept',
      createdAt: '2026-01-01T00:00:02.000Z',
      decision: { isUnfriendlyProb: 0.12, category: 'friendly', hostilityScore: 0.1, latencyMs: 35 },
    },
    {
      id: 'c3',
      platform: 'weibo',
      authorName: 'PendingUser',
      authorUid: '103',
      text: 'pending text',
      status: 'pending',
      createdAt: '2026-01-01T00:00:03.000Z',
    },
    {
      id: 'c4',
      platform: 'jike',
      authorName: 'CleanedUser',
      authorUid: '104',
      text: 'already collapsed',
      status: 'collapsed',
      createdAt: '2026-01-01T00:00:04.000Z',
    },
  ];
  const logs300 = Array.from({ length: 300 }, (_, i) => ({
    time: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(),
    platform: i % 2 === 0 ? 'weibo' : 'x',
    authorName: `Author_${i}`,
    text: `Log entry content ${i}`,
    category: 'insult_abuse',
    isUnfriendlyProb: 0.88,
    hostilityScore: 2.1,
    action: i % 3 === 0 ? 'deleted' : 'kept',
  }));
  const potentialTrolls = Array.from({ length: 12 }, (_, i) => ({
    key: `weibo:${i}`,
    platform: 'weibo',
    authorName: `RepeatTroll_${i}`,
    authorUid: `${500 + i}`,
    hitCount: 5,
    deletedCount: 5,
    hiddenCount: 0,
    collapsedCount: 0,
    flaggedCount: 0,
    avgUnfriendlyProb: 0.92,
    lastOffenseAt: '2026-01-01T00:00:00.000Z',
    recentSamples: [{ id: `s_${i}`, text: `sample ${i}`, status: 'deleted', time: '2026-01-01T00:00:00.000Z', unfriendlyProb: 0.92 }],
  }));

  const sentMessages: Array<Record<string, unknown>> = [];
  const optionsCtx: Record<string, unknown> = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    URL,
    Blob,
    Promise,
    Set,
    Map,
    navigator: { language: 'en-US' },
    location: { hash: '#queue' },
    history: {
      replaceState: (_s: unknown, _t: string, url: string) => {
        (optionsCtx.location as { hash: string }).hash = url;
      },
    },
    confirm: () => true,
    document: {
      title: '',
      documentElement: { lang: 'en' },
      getElementById: (id: string) => elements.get(id) || makeEl('div', id),
      querySelectorAll: () => [],
      createElement: (tag: string) => makeEl(tag),
      createTextNode: (t: string) => ({ textContent: t }),
      createDocumentFragment: () => {
        fragmentCreateCount += 1;
        const frag = {
          isFragment: true,
          children: [] as RichStubEl[],
          appendChild: (c: RichStubEl) => {
            frag.children.push(c);
            return c;
          },
        };
        return frag;
      },
    },
    chrome: {
      i18n: { getUILanguage: () => 'en-US' },
      permissions: { contains: async () => true, request: async () => true },
      runtime: {
        sendMessage: async (msg: Record<string, unknown>) => {
          sentMessages.push(msg);
          if (msg.type === 'GET_STATE') {
            return {
              ok: true,
              settings: {
                enabled: true,
                language: 'en',
                unfriendlyThreshold: 0.72,
                minHostilityScore: 1.25,
                pollIntervalMinutes: 5,
                recentWindowHours: 24,
                notifyOnDelete: false,
                autoWhitelistSelf: true,
                debugMode: false,
                targetCategories: ['insult_abuse'],
                whitelistUsers: [],
                platforms: {
                  weibo: { enabled: true, mode: 'auto' },
                  x: { enabled: true, mode: 'spare' },
                  jike: { enabled: true, mode: 'auto' },
                  threads: { enabled: false, mode: 'spare' },
                },
              },
              queue: queueItems,
              logs: logs300,
              ...(msg.includeTrolls !== false ? { potentialTrolls } : {}),
              stats: { scanned: 4, deleted: 0, hidden: 0, collapsed: 1, flagged: 1, kept: 1 },
              platformAuth: { weibo: true, x: true, jike: false, threads: false },
              selfAccounts: { weibo: {}, x: {}, jike: {}, threads: {} },
              platformErrors: {},
              lastCheckAt: '2026-01-01T00:05:00.000Z',
              lastError: null,
              onboardingCompleted: true,
              debugLogCount: 0,
            };
          }
          return { ok: true, deletedCount: 1, hiddenCount: 0, collapsedCount: 0, errors: [] };
        },
      },
    },
  };
  optionsCtx.globalThis = optionsCtx;
  const ctx = vm.createContext(optionsCtx);
  vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
  vm.runInContext(optionsJs, ctx, { filename: 'options.js' });
  await new Promise((r) => setTimeout(r, 30));

  // Verify single-pass KPIs rendered accurately
  assert.equal(elements.get('kpiPendingSub')!.textContent.includes('1'), true);
  assert.equal(elements.get('kpiHandled')!.textContent, '1');
  assert.equal(elements.get('kpiFlagged')!.textContent, '1');

  // Verify DocumentFragment was used during renderQueue
  assert.ok(fragmentCreateCount >= 1, 'renderQueue must use DocumentFragment');

  // 1) Clicking a queue row checkbox updates .selected & batchDeleteBtn WITHOUT recreating queueList nodes
  const queueList = elements.get('queueList')!;
  assert.equal(queueList.children.length, 4);
  const initialRowNodes = queueList.children.slice();
  assert.equal(initialRowNodes[0].getAttribute('data-item-key'), 'weibo:c1');

  let renderQueueCalls = 0;
  vm.runInContext(
    `
    const _origRenderQueue = renderQueue;
    renderQueue = function (...a) { globalThis.__rqCalls = (globalThis.__rqCalls || 0) + 1; return _origRenderQueue.apply(this, a); };
    const _origRenderTrolls = renderTrolls;
    renderTrolls = function (...a) { globalThis.__rtCalls = (globalThis.__rtCalls || 0) + 1; return _origRenderTrolls.apply(this, a); };
    const _origRenderLogs = renderLogs;
    renderLogs = function (...a) { globalThis.__rlCalls = (globalThis.__rlCalls || 0) + 1; return _origRenderLogs.apply(this, a); };
    `,
    ctx,
  );

  const firstCb = initialRowNodes[0].querySelector('.row-checkbox')!;
  firstCb.checked = true;
  for (const fn of firstCb.listeners.change || []) fn({ target: firstCb });

  renderQueueCalls = Number(ctx.__rqCalls || 0);
  assert.equal(renderQueueCalls, 0, 'Toggling a queue checkbox must NOT call renderQueue()');
  assert.equal(queueList.children.length, 4);
  for (let i = 0; i < 4; i += 1) {
    assert.equal(queueList.children[i], initialRowNodes[i], `Row node ${i} must not be recreated`);
  }
  assert.equal(initialRowNodes[0].classList.contains('selected'), true);
  assert.equal(elements.get('batchDeleteBtn')!.disabled, false);
  assert.ok(elements.get('batchDeleteBtn')!.textContent.includes('1'));

  // 2) Bulk selection handlers (selectAllCheckbox, clearSelectionBtn, selectUnfriendlyBtn) update in place
  const selectAllCb = elements.get('selectAllCheckbox')!;
  selectAllCb.checked = true;
  for (const fn of selectAllCb.listeners.change || []) fn({ target: selectAllCb });
  assert.equal(Number(ctx.__rqCalls || 0), 0, 'selectAllCheckbox must NOT call renderQueue()');
  assert.equal(initialRowNodes[0].classList.contains('selected'), true);
  assert.equal(initialRowNodes[1].classList.contains('selected'), true);
  assert.equal(initialRowNodes[2].classList.contains('selected'), true);
  assert.equal(initialRowNodes[3].classList.contains('selected'), false, 'Cleaned row stays unselected');

  // Verify batchDeleteBtn opens friendly confirmation modal when friendly item (c2) is selected
  const batchDeleteBtn = elements.get('batchDeleteBtn')!;
  for (const fn of batchDeleteBtn.listeners.click || []) await fn({});
  assert.equal(elements.get('friendlyConfirmModal')!.hidden, false, 'Friendly confirmation modal must open');

  const clearBtn = elements.get('clearSelectionBtn')!;
  for (const fn of clearBtn.listeners.click || []) fn({});
  assert.equal(Number(ctx.__rqCalls || 0), 0, 'clearSelectionBtn must NOT call renderQueue()');
  assert.equal(initialRowNodes[0].classList.contains('selected'), false);
  assert.equal(elements.get('batchDeleteBtn')!.disabled, true);

  const selectUnfriendlyBtn = elements.get('selectUnfriendlyBtn')!;
  for (const fn of selectUnfriendlyBtn.listeners.click || []) fn({});
  assert.equal(Number(ctx.__rqCalls || 0), 0, 'selectUnfriendlyBtn must NOT call renderQueue()');
  assert.equal(initialRowNodes[0].classList.contains('selected'), true, 'Unfriendly row c1 selected');
  assert.equal(initialRowNodes[1].classList.contains('selected'), false, 'Friendly row c2 not selected');

  // 3) Debounced trollSearchInput triggers at most 1 render after 150ms debounce window
  await (ctx.switchPage as (p: string) => Promise<void>)('trolls');
  ctx.__rtCalls = 0;
  const trollInput = elements.get('trollSearchInput')!;
  for (const text of ['R', 'Re', 'Rep', 'RepeatTroll_1']) {
    trollInput.value = text;
    for (const fn of trollInput.listeners.input || []) fn({ target: trollInput });
  }
  assert.equal(Number(ctx.__rtCalls || 0), 0, 'trollSearchInput must not render synchronously on keystrokes');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(Number(ctx.__rtCalls || 0), 1, 'Rapid keystrokes in trollSearchInput must trigger at most 1 debounced render');

  // 4) Logs pagination renders 50 rows on page 1 for 300 logs, supports page navigation, and debounces logSearchInput
  await (ctx.switchPage as (p: string) => Promise<void>)('logs');
  const logsTbody = elements.get('logsTableBody')!;
  const logsBar = elements.get('logsPaginationBar')!;
  assert.equal(logsTbody.children.length, 50, 'renderLogs must render 1 page (50 rows) out of 300 logs');
  assert.equal(logsBar.hidden, false);
  assert.equal(elements.get('logsPrevPageBtn')!.disabled, true);
  assert.equal(elements.get('logsNextPageBtn')!.disabled, false);

  // Navigate to page 2
  const nextBtn = elements.get('logsNextPageBtn')!;
  for (const fn of nextBtn.listeners.click || []) fn({});
  assert.equal(logsTbody.children.length, 50);
  assert.equal(elements.get('logsPrevPageBtn')!.disabled, false);
  assert.ok(logsTbody.children[0].innerHTML.includes('Author_50'), 'Page 2 should start at Author_50');

  // Change page size to 20
  const pageSizeSelect = elements.get('logsPageSizeSelect')!;
  pageSizeSelect.value = '20';
  for (const fn of pageSizeSelect.listeners.change || []) fn({ target: pageSizeSelect });
  assert.equal(logsTbody.children.length, 20, 'Changing logs page size to 20 should render 20 rows');

  // Rapid keystrokes in logSearchInput debounce to 1 render
  ctx.__rlCalls = 0;
  const logInput = elements.get('logSearchInput')!;
  for (const text of ['A', 'Au', 'Aut', 'Author_12']) {
    logInput.value = text;
    for (const fn of logInput.listeners.input || []) fn({ target: logInput });
  }
  assert.equal(Number(ctx.__rlCalls || 0), 0, 'logSearchInput must not render synchronously on keystrokes');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(Number(ctx.__rlCalls || 0), 1, 'Rapid keystrokes in logSearchInput must trigger at most 1 debounced render');
  assert.ok(logsTbody.children.length > 0 && logsTbody.children.length <= 20);
});

test('collectThreadsCookies executes exactly 6 chrome.cookies.getAll calls and preserves threads.com preference and detectedKeys logging', async () => {
  const files = buildExtensionFiles();
  const recordedQueries: Array<{ domain?: string; name?: string; url?: string }> = [];
  let cookieSet: Array<{ name: string; value: string; domain: string }> = [
    { name: 'sessionid', value: 'net_session_123456', domain: '.threads.net' },
    { name: 'csrftoken', value: 'net_csrf_token', domain: '.threads.net' },
    { name: 'ds_user_id', value: '999001', domain: '.threads.net' },
    { name: 'sessionid', value: 'com_session_987654', domain: '.threads.com' },
    { name: 'csrftoken', value: 'com_csrf_token', domain: '.threads.com' },
    { name: 'ds_user_id', value: '888002', domain: '.threads.com' },
    { name: 'ig_did', value: 'device_id_abc', domain: '.threads.com' },
  ];

  const { sandbox, store } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      recordedQueries.push(query);
      return cookieSet.filter((c) => {
        if (query.name && c.name !== query.name) return false;
        if (query.domain) {
          return c.domain === query.domain || c.domain === `.${query.domain}`;
        }
        if (query.url) {
          const host = new URL(query.url).hostname;
          return host === c.domain.replace(/^\./, '') || host.endsWith(c.domain);
        }
        return false;
      });
    },
  });

  store.settings = { debugMode: true };
  vm.runInContext('debugModeCached = true;', sandbox);

  const collectThreadsCookies = sandbox.collectThreadsCookies as () => Promise<Array<{ name: string; value: string; domain: string }>>;
  const getThreadsSession = sandbox.getThreadsSession as (cachedSelf?: unknown, opts?: unknown) => Promise<{
    loggedIn: boolean;
    csrftoken: string;
    baseOrigin: string;
    selfUid: string;
    selfName: string;
  }>;

  const collected = await collectThreadsCookies();
  assert.equal(recordedQueries.length, 6, 'collectThreadsCookies must issue exactly 6 chrome.cookies.getAll calls');
  assert.equal(
    recordedQueries.some((q) => 'name' in q && Boolean(q.name)),
    false,
    'collectThreadsCookies must not issue redundant name-filtered domain queries',
  );
  assert.equal(collected.length, 7, 'All unique cookies from both threads.com and threads.net must be returned');

  recordedQueries.length = 0;
  const sessionCom = await getThreadsSession(null, { skipNetworkProbe: true });
  assert.equal(recordedQueries.length, 6, 'getThreadsSession must issue exactly 6 chrome.cookies.getAll calls');
  assert.equal(sessionCom.loggedIn, true);
  assert.equal(sessionCom.baseOrigin, 'https://www.threads.com', 'threads.com must be preferred over threads.net');
  assert.equal(sessionCom.csrftoken, 'com_csrf_token');
  assert.equal(sessionCom.selfUid, '888002');

  // Flush buffered debug logs and verify detectedKeys is logged
  await (vm.runInContext('flushDebugLogs()', sandbox) as Promise<void>);
  const debugLogs = (store.debugLogs as Array<{ event: string; detail?: { detectedKeys?: string[] } }>) || [];
  const checkLog = debugLogs.find((l) => l.event === 'threads.session_check');
  assert.ok(checkLog, 'threads.session_check debug log must be recorded');
  assert.deepEqual(
    checkLog!.detail?.detectedKeys,
    ['csrftoken', 'ds_user_id', 'ig_did', 'sessionid'],
    'detectedKeys must list deduplicated sorted cookie names',
  );

  // Verify threads.net fallback when only threads.net cookies exist
  cookieSet = cookieSet.filter((c) => c.domain.includes('threads.net'));
  recordedQueries.length = 0;
  const sessionNet = await getThreadsSession(null, { skipNetworkProbe: true });
  assert.equal(recordedQueries.length, 6);
  assert.equal(sessionNet.loggedIn, true);
  assert.equal(sessionNet.baseOrigin, 'https://www.threads.net');
  assert.equal(sessionNet.csrftoken, 'net_csrf_token');
  assert.equal(sessionNet.selfUid, '999001');
});

test('pullAndMaybeScan resolves each platform session once across fetches and 5 moderated comments per platform, while GET_STATE and GET_POPUP_STATE stay fresh', async () => {
  const files = buildExtensionFiles();
  const nowIso = new Date().toISOString();
  const nowSec = Math.floor(Date.now() / 1000);
  const nowTwitter = new Date().toUTCString();

  const makeThreadsHtml = () => {
    const stories = Array.from({ length: 5 }, (_, idx) => ({
      pk: `th_reply_${idx + 1}`,
      notif_name: 'reply',
      body: { plaintext: `Threads hostile reply ${idx + 1}` },
      timestamp: nowSec - idx,
      sender_users: [{ pk: `th_user_${idx + 1}`, username: `th_troll_${idx + 1}` }],
      ufi_media: {
        pk: `th_reply_${idx + 1}`,
        id: `th_reply_${idx + 1}_999`,
        code: `THCODE${idx + 1}`,
        taken_at: nowSec - idx,
        caption: { text: `Threads hostile reply ${idx + 1}` },
        user: { pk: `th_user_${idx + 1}`, username: `th_troll_${idx + 1}` },
      },
      destination: `https://www.threads.com/@th_troll_${idx + 1}/post/THCODE${idx + 1}`,
    }));
    const payload = [
      'RelayPrefetchedStreamCache',
      'next',
      null,
      [
        'BarcelonaActivityFeedQuery',
        {
          __bbox: {
            result: {
              data: {
                notifications: {
                  edges: stories.map((node) => ({ node })),
                },
              },
            },
          },
        },
      ],
    ];
    return `<html><script>{"DTSGInitialData",[],{"token":"dtsg_mock_123"}}{"LSD",[],{"token":"lsd_mock_123"}}</script><script type="application/json">${JSON.stringify(payload)}</script></html>`;
  };

  let weiboLoggedIn = true;

  const { sandbox, store, sendMessage } = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain === 'weibo.com') {
        if (!weiboLoggedIn) return [];
        if (query.name === 'SUB') return [{ name: 'SUB', value: 'weibo_sub_valid_token', domain: '.weibo.com' }];
        if (query.name === 'XSRF-TOKEN') return [{ name: 'XSRF-TOKEN', value: 'weibo_xsrf_123', domain: 'weibo.com' }];
        if (query.name === 'SUP') return [{ name: 'SUP', value: encodeURIComponent('uid=1000&nick=OwnerWeibo'), domain: '.weibo.com' }];
        return [];
      }
      if (query.domain === 'x.com') {
        if (query.name === 'auth_token') return [{ name: 'auth_token', value: 'x_auth_token_123456', domain: '.x.com' }];
        if (query.name === 'ct0') return [{ name: 'ct0', value: 'x_ct0_token_123', domain: '.x.com' }];
        if (query.name === 'twid') return [{ name: 'twid', value: encodeURIComponent('u=2000'), domain: '.x.com' }];
        return [];
      }
      if (query.domain === 'twitter.com') return [];
      if (query.domain === 'okjike.com' || query.domain === 'ruguoapp.com') {
        return [{ name: 'x-jike-access-token', value: 'jike_valid_access_token_123', domain: '.okjike.com' }];
      }
      if (query.domain === 'threads.com' || (query.url && query.url.includes('threads.com'))) {
        return [
          { name: 'sessionid', value: 'threads_session_123456', domain: '.threads.com' },
          { name: 'csrftoken', value: 'threads_csrf_123', domain: '.threads.com' },
          { name: 'ds_user_id', value: '4000', domain: '.threads.com' },
        ];
      }
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.95, confidence: 0.95 },
              unfriendly_category: { choice: 'insult', confidence: 0.95, probabilities: { insult: 0.95 } },
              hostility_level: { score: 3, confidence: 0.95 },
            },
          }),
        };
      }
      if (url.includes('weibo.com/ajax/message/cmt')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: 1,
            data: {
              comments: Array.from({ length: 5 }, (_, idx) => ({
                idstr: `wb_${idx + 1}`,
                text_raw: `Weibo hostile comment ${idx + 1}`,
                created_at: nowIso,
                user: { idstr: `wb_u_${idx + 1}`, screen_name: `wb_troll_${idx + 1}` },
                status: { idstr: 'wb_post_1', text_raw: 'My Weibo post' },
              })),
            },
          }),
        };
      }
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('x.com/i/api/2/notifications/mentions.json')) {
        const tweets: Record<string, unknown> = {};
        const users: Record<string, unknown> = {
          '2000': { id_str: '2000', screen_name: 'owner_x', name: 'Owner X' },
        };
        for (let i = 1; i <= 5; i += 1) {
          tweets[`x_${i}`] = {
            id_str: `x_${i}`,
            full_text: `X hostile reply ${i}`,
            created_at: nowTwitter,
            user_id_str: `x_u_${i}`,
            in_reply_to_status_id_str: 'x_root_1',
            in_reply_to_user_id_str: '2000',
            in_reply_to_screen_name: 'owner_x',
            conversation_id_str: 'x_root_1',
          };
          users[`x_u_${i}`] = { id_str: `x_u_${i}`, screen_name: `x_troll_${i}`, name: `X Troll ${i}` };
        }
        return { ok: true, status: 200, json: async () => ({ globalObjects: { tweets, users } }) };
      }
      if (url.includes('x.com/i/api/2/notifications/all.json') || url.includes('x.com/i/api/2/search/adaptive.json') || url.includes('x.com/i/api/2/timeline/')) {
        return { ok: true, status: 200, json: async () => ({ globalObjects: { tweets: {}, users: {} } }) };
      }
      if (url.includes('/ModerateTweet')) {
        return { ok: true, status: 200, json: async () => ({ data: { moderate_tweet: { ok: true } } }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/notifications/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: Array.from({ length: 5 }, (_, idx) => ({
              id: `jk_notif_${idx + 1}`,
              type: 'COMMENT_ON_POST',
              createdAt: nowIso,
              actionItem: {
                id: `jk_${idx + 1}`,
                content: `Jike hostile comment ${idx + 1}`,
                targetType: 'ORIGINAL_POST',
                targetId: 'jk_post_1',
                users: [{ username: `jk_u_${idx + 1}`, screenName: `jk_troll_${idx + 1}` }],
              },
              referenceItem: { id: 'jk_post_1', type: 'ORIGINAL_POST', content: 'My Jike post' },
            })),
          }),
        };
      }
      if (url.includes('api.ruguoapp.com/1.0/comments/hide') || url.includes('api.ruguoapp.com/1.0/notifications/stop')) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('threads.com/activity/replies')) {
        const html = makeThreadsHtml();
        return { ok: true, status: 200, json: async () => ({}), text: async () => html };
      }
      if (url.includes('threads.com/api/graphql')) {
        return { ok: true, status: 200, json: async () => ({ status: 'ok', data: { hide_reply: true } }) };
      }
      return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
    },
  });

  store.jikeAccessToken = 'jike_valid_access_token_123';
  store.selfAccounts = {
    weibo: { uid: '1000', name: 'OwnerWeibo' },
    x: { uid: '2000', name: 'owner_x' },
    jike: { uid: '3000', name: 'owner_jike' },
    threads: { uid: '4000', name: 'owner_threads' },
  };
  store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '999888777666555',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };
  store.settings = {
    enabled: true,
    decisionProvider: {
      activeProvider: 'gemini',
      providers: {
        gemini: { apiKey: 'test_gemini_key', model: 'gemini-decision-2', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
      },
    },
    platforms: {
      weibo: { enabled: true, mode: 'auto' },
      x: { enabled: true, mode: 'auto' },
      jike: { enabled: true, mode: 'auto' },
      threads: { enabled: true, mode: 'auto' },
    },
  };

  // Instrument all 4 get*Session functions inside the VM sandbox
  vm.runInContext(
    `
    globalThis.__sessionCalls = { weibo: 0, x: 0, jike: 0, threads: 0 };
    const _origGetWeibo = getWeiboSession;
    getWeiboSession = async function (...args) { globalThis.__sessionCalls.weibo += 1; return _origGetWeibo.apply(this, args); };
    const _origGetX = getXSession;
    getXSession = async function (...args) { globalThis.__sessionCalls.x += 1; return _origGetX.apply(this, args); };
    const _origGetJike = getJikeSession;
    getJikeSession = async function (...args) { globalThis.__sessionCalls.jike += 1; return _origGetJike.apply(this, args); };
    const _origGetThreads = getThreadsSession;
    getThreadsSession = async function (...args) { globalThis.__sessionCalls.threads += 1; return _origGetThreads.apply(this, args); };
    `,
    sandbox,
  );

  const result = await (sandbox.pullAndMaybeScan as (opts: { autoScan: boolean; force: boolean }) => Promise<{
    ok: boolean;
    pulledCount: number;
    scannedCount: number;
  }>)({ autoScan: true, force: true });

  assert.equal(result.ok, true);
  assert.equal(result.pulledCount, 20, 'Expected 5 comments fetched from each of the 4 platforms');
  assert.equal(result.scannedCount, 20, 'Expected all 20 comments to be evaluated and moderated');

  const queue = store.queue as Array<{ platform: string; status: string }>;
  assert.equal(queue.filter((i) => i.platform === 'weibo' && i.status === 'deleted').length, 5);
  assert.equal(queue.filter((i) => i.platform === 'x' && i.status === 'hidden').length, 5);
  assert.equal(queue.filter((i) => i.platform === 'jike' && i.status === 'collapsed').length, 5);
  assert.equal(queue.filter((i) => i.platform === 'threads' && i.status === 'hidden').length, 5);

  const calls = { ...(sandbox.__sessionCalls as Record<string, number>) };
  assert.deepEqual(
    calls,
    { weibo: 1, x: 1, jike: 1, threads: 1 },
    'pullAndMaybeScan must resolve each platform session exactly once across fetches and 20 moderated comments',
  );

  // Guardrail: GET_STATE and GET_POPUP_STATE must reflect fresh browser cookies (no cross-request cache)
  weiboLoggedIn = false;
  const popupState = await sendMessage({ type: 'GET_POPUP_STATE' });
  assert.equal((popupState.platformAuth as Record<string, boolean>).weibo, false, 'GET_POPUP_STATE must reflect logged-out Weibo cookie immediately');
  const fullState = await sendMessage({ type: 'GET_STATE' });
  assert.equal((fullState.platformAuth as Record<string, boolean>).weibo, false, 'GET_STATE must reflect logged-out Weibo cookie immediately');
});

test('SCAN_ALL_PENDING and ENFORCE_COMMENTS_BATCH with 20 Threads comments each record at most 6 chrome.cookies.getAll calls total', async () => {
  const files = buildExtensionFiles();

  const make20ThreadsComments = (prefix: string) =>
    Array.from({ length: 20 }, (_, idx) => ({
      id: `${prefix}_${idx + 1}`,
      platform: 'threads',
      authorName: `th_user_${idx + 1}`,
      authorUid: `th_uid_${idx + 1}`,
      text: `Hostile Threads reply ${idx + 1}`,
      targetId: `th_parent_${idx + 1}`,
      status: 'pending',
      createdAt: new Date(Date.now() - idx * 1000).toISOString(),
    }));

  // 1) SCAN_ALL_PENDING with 20 Threads comments under AI_SCAN_CONCURRENCY=4
  let scanCookieCalls = 0;
  const scanEnv = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      scanCookieCalls += 1;
      if (query.domain === 'threads.com' || (query.url && query.url.includes('threads.com'))) {
        return [
          { name: 'sessionid', value: 'th_sess_batch_123456', domain: '.threads.com' },
          { name: 'csrftoken', value: 'th_csrf_batch_123', domain: '.threads.com' },
          { name: 'ds_user_id', value: '5001', domain: '.threads.com' },
        ];
      }
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.96, confidence: 0.95 },
              unfriendly_category: { choice: 'insult', confidence: 0.95, probabilities: { insult: 0.95 } },
              hostility_level: { score: 3, confidence: 0.95 },
            },
          }),
        };
      }
      if (url.includes('threads.com/api/graphql')) {
        return { ok: true, status: 200, json: async () => ({ status: 'ok', data: { hide_reply: true } }) };
      }
      return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
    },
  });

  scanEnv.store.queue = make20ThreadsComments('scan_th');
  scanEnv.store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '999888777666555',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };
  scanEnv.store.settings = {
    enabled: true,
    decisionProvider: {
      activeProvider: 'gemini',
      providers: {
        gemini: { apiKey: 'test_gemini_key', model: 'gemini-decision-2', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
      },
    },
    platforms: {
      weibo: { enabled: false, mode: 'auto' },
      x: { enabled: false, mode: 'auto' },
      jike: { enabled: false, mode: 'auto' },
      threads: { enabled: true, mode: 'auto' },
    },
  };
  vm.runInContext(
    `threadsRuntimeCache = { origin: 'https://www.threads.com', fbDtsg: 'dtsg_1', lsd: 'lsd_1', rev: '1', viewerUsername: 'owner', viewerPk: '5001', lastHtml: '', fetchedAt: Date.now() };`,
    scanEnv.sandbox,
  );

  const scanRes = await scanEnv.sendMessage({ type: 'SCAN_ALL_PENDING', platform: 'threads' });
  assert.equal(scanRes.ok, true);
  assert.equal(scanRes.processed, 20);
  assert.equal(
    (scanEnv.store.queue as Array<{ status: string }>).filter((i) => i.status === 'hidden').length,
    20,
    'All 20 Threads comments must be hidden during SCAN_ALL_PENDING',
  );
  assert.ok(
    scanCookieCalls <= 6,
    `SCAN_ALL_PENDING with 20 Threads comments must record at most 6 chrome.cookies.getAll calls, got ${scanCookieCalls}`,
  );
  assert.equal(scanCookieCalls, 6);

  // 2) ENFORCE_COMMENTS_BATCH with 20 Threads comments (spanning 2 chunks of 10)
  let enforceCookieCalls = 0;
  const enforceEnv = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      enforceCookieCalls += 1;
      if (query.domain === 'threads.com' || (query.url && query.url.includes('threads.com'))) {
        return [
          { name: 'sessionid', value: 'th_sess_enforce_123456', domain: '.threads.com' },
          { name: 'csrftoken', value: 'th_csrf_enforce_123', domain: '.threads.com' },
          { name: 'ds_user_id', value: '5002', domain: '.threads.com' },
        ];
      }
      return [];
    },
    fetchHandler: async (url) => {
      if (url.includes('threads.com/api/graphql')) {
        return { ok: true, status: 200, json: async () => ({ status: 'ok', data: { hide_reply: true } }) };
      }
      return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
    },
  });

  const enforceItems = make20ThreadsComments('enf_th');
  enforceEnv.store.queue = enforceItems;
  enforceEnv.store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '999888777666555',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };
  vm.runInContext(
    `threadsRuntimeCache = { origin: 'https://www.threads.com', fbDtsg: 'dtsg_2', lsd: 'lsd_2', rev: '1', viewerUsername: 'owner', viewerPk: '5002', lastHtml: '', fetchedAt: Date.now() };`,
    enforceEnv.sandbox,
  );

  const enforceRes = await enforceEnv.sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: enforceItems.map((i) => ({ id: i.id, platform: 'threads' })),
  });
  assert.equal(enforceRes.ok, true);
  assert.equal(enforceRes.hiddenCount, 20);
  assert.ok(
    enforceCookieCalls <= 6,
    `ENFORCE_COMMENTS_BATCH with 20 Threads comments must record at most 6 chrome.cookies.getAll calls, got ${enforceCookieCalls}`,
  );
  assert.equal(enforceCookieCalls, 6);
});

test('Jike HTTP 401 on item 1 of a batch triggers refreshJikeAccessToken once, updates shared session and in-memory jikeAccessToken, and lets item 2 succeed without a second refresh', async () => {
  const files = buildExtensionFiles();
  const STALE_TOKEN = 'jike_stale_access_token_111111';
  const FRESH_TOKEN = 'jike_fresh_access_token_222222';
  const REFRESH_TOKEN = 'jike_refresh_token_333333';

  let refreshCalls = 0;
  const collapseTokensUsed: string[] = [];

  const { sandbox, store, sendMessage } = bootBackgroundSandbox(files, {
    cookiesHandler: () => [],
    fetchHandler: async (url, init) => {
      if (url.includes('app_auth_tokens.refresh')) {
        refreshCalls += 1;
        return {
          ok: true,
          status: 200,
          headers: {
            get: (k: string) => (k.toLowerCase() === 'x-jike-access-token' ? FRESH_TOKEN : null),
          },
          json: async () => ({ 'x-jike-access-token': FRESH_TOKEN }),
        };
      }
      if (url.includes('api.ruguoapp.com/1.0/comments/hide')) {
        const tok = init?.headers?.['x-jike-access-token'] || '';
        collapseTokensUsed.push(tok);
        if (tok === STALE_TOKEN) {
          return { ok: false, status: 401, json: async () => ({ error: 'unauthorized' }) };
        }
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('api.ruguoapp.com/1.0/notifications/stop')) {
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              is_unfriendly: { noul: 0.94, confidence: 0.95 },
              unfriendly_category: { choice: 'insult', confidence: 0.95, probabilities: { insult: 0.95 } },
              hostility_level: { score: 3, confidence: 0.95 },
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  store.jikeAccessToken = STALE_TOKEN;
  store.jikeRefreshToken = REFRESH_TOKEN;
  store.queue = [
    { id: 'jk_b1', platform: 'jike', authorName: 'troll1', text: 'bad 1', targetType: 'ORIGINAL_POST', targetId: 'p1', status: 'pending' },
    { id: 'jk_b2', platform: 'jike', authorName: 'troll2', text: 'bad 2', targetType: 'ORIGINAL_POST', targetId: 'p1', status: 'pending' },
    { id: 'jk_b3', platform: 'jike', authorName: 'troll3', text: 'bad 3', targetType: 'ORIGINAL_POST', targetId: 'p1', status: 'pending' },
  ];

  const batchRes = await sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [
      { id: 'jk_b1', platform: 'jike' },
      { id: 'jk_b2', platform: 'jike' },
      { id: 'jk_b3', platform: 'jike' },
    ],
  });

  assert.equal(batchRes.ok, true);
  assert.equal(batchRes.collapsedCount, 3);
  assert.equal(refreshCalls, 1, 'refreshJikeAccessToken must be called exactly once for the entire batch');
  assert.equal(store.jikeAccessToken, FRESH_TOKEN, 'Refreshed token must be persisted to chrome.storage.local');
  assert.deepEqual(
    collapseTokensUsed,
    [STALE_TOKEN, FRESH_TOKEN, FRESH_TOKEN, FRESH_TOKEN],
    'Item 1 hits 401 then retries with fresh token; items 2 and 3 use fresh token immediately',
  );

  // Also verify evaluateAndApplySingle updates state.jikeAccessToken in memory on refresh
  refreshCalls = 0;
  collapseTokensUsed.length = 0;
  const inMemoryState = {
    settings: {
      decisionProvider: {
        activeProvider: 'gemini',
        providers: {
          gemini: { apiKey: 'test_key', model: 'gemini-decision-2', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
        },
      },
      platforms: { jike: { enabled: true, mode: 'auto' } },
      unfriendlyThreshold: 0.78,
      minHostilityScore: 1.5,
      targetCategories: ['insult'],
      whitelistUsers: [],
      autoWhitelistSelf: true,
      notifyOnDelete: false,
    },
    jikeAccessToken: STALE_TOKEN,
    jikeRefreshToken: REFRESH_TOKEN,
    selfAccounts: { weibo: {}, x: {}, jike: {}, threads: {} },
    stats: { scanned: 0, deleted: 0, hidden: 0, collapsed: 0, flagged: 0, kept: 0 },
    logs: [],
    offenderHistory: [],
  };
  const sharedSessions: Record<string, unknown> = {};
  const evaluateAndApplySingle = sandbox.evaluateAndApplySingle as (
    item: Record<string, unknown>,
    state: Record<string, unknown>,
    sessionMap?: Record<string, unknown>,
  ) => Promise<unknown>;

  await evaluateAndApplySingle(
    { id: 'jk_s1', platform: 'jike', authorName: 'u1', text: 'insult 1', targetType: 'ORIGINAL_POST', targetId: 'p1' },
    inMemoryState,
    sharedSessions,
  );
  assert.equal(inMemoryState.jikeAccessToken, FRESH_TOKEN, 'state.jikeAccessToken must be updated in memory after item 1 refresh');
  assert.equal(refreshCalls, 1);

  await evaluateAndApplySingle(
    { id: 'jk_s2', platform: 'jike', authorName: 'u2', text: 'insult 2', targetType: 'ORIGINAL_POST', targetId: 'p1' },
    inMemoryState,
    sharedSessions,
  );
  assert.equal(refreshCalls, 1, 'Item 2 must succeed without triggering a second refresh');
  assert.deepEqual(collapseTokensUsed, [STALE_TOKEN, FRESH_TOKEN, FRESH_TOKEN]);
});

test('missing Weibo XSRF and missing Threads CSRF trigger refresh once on item 1 and reuse refreshed credentials on later batch items', async () => {
  const files = buildExtensionFiles();

  // 1) Weibo missing XSRF token in ENFORCE_COMMENTS_BATCH
  let weiboXsrfValue = '';
  let weiboRefreshProbeCalls = 0;
  const weiboDeleteXsrfHeaders: string[] = [];

  const weiboEnv = bootBackgroundSandbox(files, {
    cookiesGetHandler: (query) => {
      if (query.name === 'XSRF-TOKEN' && weiboXsrfValue) {
        return { name: 'XSRF-TOKEN', value: weiboXsrfValue, domain: 'weibo.com' };
      }
      return null;
    },
    cookiesHandler: (query) => {
      if (query.domain === 'weibo.com' && query.name === 'SUB') {
        return [{ name: 'SUB', value: 'weibo_sub_cookie_123456', domain: '.weibo.com' }];
      }
      if (query.domain === 'weibo.com' && query.name === 'XSRF-TOKEN' && weiboXsrfValue) {
        return [{ name: 'XSRF-TOKEN', value: weiboXsrfValue, domain: 'weibo.com' }];
      }
      return [];
    },
    fetchHandler: async (url, init) => {
      if (url.includes('weibo.com/ajax/message/cmt?subtype=0&page=1')) {
        weiboRefreshProbeCalls += 1;
        weiboXsrfValue = 'weibo_refreshed_xsrf_777';
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      if (url.includes('weibo.com/ajax/statuses/destroyComment')) {
        weiboDeleteXsrfHeaders.push(init?.headers?.['X-XSRF-TOKEN'] || '');
        return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  weiboEnv.store.queue = [
    { id: 'wb_x1', platform: 'weibo', authorName: 'u1', text: 'bad 1', status: 'pending' },
    { id: 'wb_x2', platform: 'weibo', authorName: 'u2', text: 'bad 2', status: 'pending' },
    { id: 'wb_x3', platform: 'weibo', authorName: 'u3', text: 'bad 3', status: 'pending' },
  ];

  const wbRes = await weiboEnv.sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [
      { id: 'wb_x1', platform: 'weibo' },
      { id: 'wb_x2', platform: 'weibo' },
      { id: 'wb_x3', platform: 'weibo' },
    ],
  });
  assert.equal(wbRes.ok, true);
  assert.equal(wbRes.deletedCount, 3);
  assert.equal(weiboRefreshProbeCalls, 1, 'refreshWeiboXsrf must be called once when XSRF is initially missing');
  assert.deepEqual(
    weiboDeleteXsrfHeaders,
    ['weibo_refreshed_xsrf_777', 'weibo_refreshed_xsrf_777', 'weibo_refreshed_xsrf_777'],
    'All 3 Weibo deletions must reuse the refreshed XSRF token',
  );

  // 2) Threads missing CSRF token in ENFORCE_COMMENTS_BATCH
  let threadsCsrfHomeFetches = 0;
  const threadsGqlCsrfHeaders: string[] = [];

  const threadsEnv = bootBackgroundSandbox(files, {
    cookiesHandler: (query) => {
      if (query.domain === 'threads.com' || (query.url && query.url.includes('threads.com'))) {
        return [
          { name: 'sessionid', value: 'th_sess_nocsrf_123456', domain: '.threads.com' },
          { name: 'ds_user_id', value: '6001', domain: '.threads.com' },
        ];
      }
      return [];
    },
    fetchHandler: async (url, init) => {
      if (url === 'https://www.threads.com/') {
        threadsCsrfHomeFetches += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () => '<html><script>{"csrf_token":"threads_refreshed_csrf_888"}</script></html>',
        };
      }
      if (url.includes('threads.com/api/graphql')) {
        threadsGqlCsrfHeaders.push(init?.headers?.['x-csrftoken'] || '');
        return { ok: true, status: 200, json: async () => ({ status: 'ok', data: { hide_reply: true } }) };
      }
      return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
    },
  });

  threadsEnv.store.queue = [
    { id: 'th_c1', platform: 'threads', authorName: 'u1', text: 'bad 1', targetId: 'tp1', status: 'pending' },
    { id: 'th_c2', platform: 'threads', authorName: 'u2', text: 'bad 2', targetId: 'tp2', status: 'pending' },
    { id: 'th_c3', platform: 'threads', authorName: 'u3', text: 'bad 3', targetId: 'tp3', status: 'pending' },
  ];
  threadsEnv.store.threadsHideMutationCache = {
    opName: 'BarcelonaHideReplyMutation',
    docId: '999888777666555',
    argNames: ['mediaID'],
    discoveredAt: Date.now(),
  };
  vm.runInContext(
    `threadsRuntimeCache = { origin: 'https://www.threads.com', fbDtsg: 'dtsg_c', lsd: 'lsd_c', rev: '1', viewerUsername: 'owner', viewerPk: '6001', lastHtml: '', fetchedAt: Date.now() };`,
    threadsEnv.sandbox,
  );

  const thRes = await threadsEnv.sendMessage({
    type: 'ENFORCE_COMMENTS_BATCH',
    items: [
      { id: 'th_c1', platform: 'threads' },
      { id: 'th_c2', platform: 'threads' },
      { id: 'th_c3', platform: 'threads' },
    ],
  });
  assert.equal(thRes.ok, true);
  assert.equal(thRes.hiddenCount, 3);
  assert.equal(threadsCsrfHomeFetches, 1, 'ensureThreadsCsrfToken must fetch homepage CSRF once when initially missing');
  assert.deepEqual(
    threadsGqlCsrfHeaders,
    ['threads_refreshed_csrf_888', 'threads_refreshed_csrf_888', 'threads_refreshed_csrf_888'],
    'All 3 Threads hide requests must reuse the refreshed CSRF token',
  );
});

test('benchmark: 500 appendDebugLog calls with debugMode: false execute zero sanitizeDebugValue passes and zero chrome.storage.local calls', async () => {
  const files = buildExtensionFiles();
  let storageGetCalls = 0;
  let storageSetCalls = 0;
  const { sandbox, store } = bootBackgroundSandbox(files, {
    onStorageGet: () => {
      storageGetCalls += 1;
    },
    onStorageSet: () => {
      storageSetCalls += 1;
    },
  });

  // Settle initial sw.wakeup cold-start check with debugMode disabled
  store.settings = { debugMode: false };
  await new Promise((r) => setTimeout(r, 20));
  vm.runInContext('debugModeCached = false;', sandbox);

  let sanitizeCalls = 0;
  const origSanitize = sandbox.sanitizeDebugValue as (v: unknown, d?: number) => unknown;
  sandbox.sanitizeDebugValue = (v: unknown, d?: number) => {
    sanitizeCalls += 1;
    return origSanitize(v, d);
  };

  storageGetCalls = 0;
  storageSetCalls = 0;

  const appendDebugLog = sandbox.appendDebugLog as (
    level: string,
    source: string,
    event: string,
    detail?: unknown,
    durationMs?: number | null,
  ) => Promise<void>;

  const payload = {
    nested: { a: { b: { c: 'Bearer secretToken1234567890' } } },
    apiKey: 'secret-api-key',
    items: Array.from({ length: 20 }, (_, i) => ({ id: i, text: `item-${i}` })),
  };

  const startedAt = performance.now();
  for (let i = 0; i < 500; i += 1) {
    await appendDebugLog('info', 'poll', `poll.evt_${i}`, payload, i);
  }
  const elapsedMs = performance.now() - startedAt;

  assert.equal(sanitizeCalls, 0, 'Zero sanitizeDebugValue calls must occur when debugMode is false');
  assert.equal(storageGetCalls, 0, 'Zero chrome.storage.local.get calls must occur when debugMode is false');
  assert.equal(storageSetCalls, 0, 'Zero chrome.storage.local.set calls must occur when debugMode is false');
  assert.equal(elapsedMs < 500, true, `500 disabled appendDebugLog calls should be near-instant, took ${elapsedMs.toFixed(2)}ms`);
});

test('cold-start appendDebugLog checks isDebugEnabled before sanitizing and chrome.storage.onChanged keeps debugModeCached current', async () => {
  const files = buildExtensionFiles();
  const { sandbox, store, triggerStorageChanged } = bootBackgroundSandbox(files);
  await new Promise((r) => setTimeout(r, 20));

  let sanitizeCalls = 0;
  const origSanitize = sandbox.sanitizeDebugValue as (v: unknown, d?: number) => unknown;
  sandbox.sanitizeDebugValue = (v: unknown, d?: number) => {
    sanitizeCalls += 1;
    return origSanitize(v, d);
  };

  // Cold start with debugMode: false in storage
  store.settings = { debugMode: false };
  vm.runInContext('debugModeCached = null; debugModeInitPromise = null;', sandbox);
  const appendDebugLog = sandbox.appendDebugLog as (
    level: string,
    source: string,
    event: string,
    detail?: unknown,
  ) => Promise<void>;
  await appendDebugLog('info', 'lifecycle', 'cold.off', { secret: 'should-not-sanitize' });
  assert.equal(sanitizeCalls, 0, 'Cold-start with debugMode: false must not call sanitizeDebugValue');
  assert.equal(vm.runInContext('debugModeCached', sandbox), false);

  // External storage update via chrome.storage.onChanged enables debugModeCached
  store.settings = { debugMode: true };
  triggerStorageChanged({ settings: { oldValue: { debugMode: false }, newValue: { debugMode: true } } }, 'local');
  assert.equal(vm.runInContext('debugModeCached', sandbox), true);

  // Cold start with debugMode: true in storage sanitizes only after isDebugEnabled resolves true
  vm.runInContext('debugModeCached = null; debugModeInitPromise = null;', sandbox);
  await appendDebugLog('info', 'lifecycle', 'cold.on', { apiKey: 'top-secret' });
  assert.ok(sanitizeCalls > 0, 'Cold-start with debugMode: true must sanitize after checking isDebugEnabled');
  await (vm.runInContext('flushDebugLogs()', sandbox) as Promise<void>);
  const logs = store.debugLogs as Array<{ event: string; detail?: { apiKey?: string } }>;
  const coldOn = logs.find((e) => e.event === 'cold.on');
  assert.ok(coldOn, 'cold.on entry must be persisted after flush');
  assert.equal(coldOn!.detail?.apiKey, '[REDACTED]');

  // Disabling via storage.onChanged updates debugModeCached back to false
  triggerStorageChanged({ settings: { oldValue: { debugMode: true }, newValue: { debugMode: false } } }, 'local');
  assert.equal(vm.runInContext('debugModeCached', sandbox), false);
});

test('benchmark: 50 rapid appendDebugLog calls with debugMode: true perform at most 3 chrome.storage.local.set calls and preserve newest-first order', async () => {
  const files = buildExtensionFiles();
  let debugLogsSetCalls = 0;
  const { sandbox, store } = bootBackgroundSandbox(files, {
    onStorageSet: (patch) => {
      if ('debugLogs' in patch) debugLogsSetCalls += 1;
    },
  });

  await new Promise((r) => setTimeout(r, 20));
  store.settings = { debugMode: true };
  store.debugLogs = [];
  store.debugLogCount = 0;
  vm.runInContext('debugModeCached = true; debugLogBuffer = []; clearDebugLogFlushTimer();', sandbox);
  debugLogsSetCalls = 0;

  const appendDebugLog = sandbox.appendDebugLog as (
    level: string,
    source: string,
    event: string,
    detail?: unknown,
  ) => Promise<void>;

  for (let i = 1; i <= 50; i += 1) {
    appendDebugLog('info', 'poll', `burst.evt_${i}`, { seq: i });
  }
  await (vm.runInContext('flushDebugLogs()', sandbox) as Promise<void>);

  assert.ok(
    debugLogsSetCalls >= 1 && debugLogsSetCalls <= 3,
    `Expected at most 3 chrome.storage.local.set calls for 50 rapid events, got ${debugLogsSetCalls}`,
  );
  const saved = store.debugLogs as Array<{ event: string; detail?: { seq?: number } }>;
  assert.equal(saved.length, 50, 'All 50 entries must be preserved');
  assert.equal(store.debugLogCount, 50);
  // Newest-first order: burst.evt_50 down to burst.evt_1
  assert.equal(saved[0].event, 'burst.evt_50');
  assert.equal(saved[0].detail?.seq, 50);
  assert.equal(saved[49].event, 'burst.evt_1');
  assert.equal(saved[49].detail?.seq, 1);
  for (let idx = 0; idx < 50; idx += 1) {
    assert.equal(saved[idx].detail?.seq, 50 - idx, `Entry at index ${idx} out of newest-first order`);
  }
});

test('EXPORT_DEBUG_LOGS after a burst of background + popup logs returns every redacted entry and CLEAR_DEBUG_LOGS empties debugLogs and popupFallbackDebugLogs', async () => {
  const files = buildExtensionFiles();
  const { sendMessage, sandbox, store } = bootBackgroundSandbox(files);
  await new Promise((r) => setTimeout(r, 20));

  const secretKey = 'AI' + 'zaSyBurstRedactionTestKey12345';
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: true } });

  const appendDebugLog = sandbox.appendDebugLog as (
    level: string,
    source: string,
    event: string,
    detail?: unknown,
  ) => Promise<void>;

  // Burst of background logs (buffered in memory, < 20 so debounce timer is pending)
  for (let i = 1; i <= 5; i += 1) {
    appendDebugLog('info', 'poll', `bg.burst_${i}`, {
      seq: i,
      apiKey: secretKey,
      note: `token Bearer secretBearerValue9876543210 ${secretKey}`,
    });
  }
  // Concurrent popup logs routed via APPEND_DEBUG_LOG
  for (let i = 1; i <= 3; i += 1) {
    await sendMessage({
      type: 'APPEND_DEBUG_LOG',
      level: 'info',
      source: 'popup',
      event: `popup.burst_${i}`,
      detail: { seq: i, authorization: 'Bearer popupSecretToken999999999' },
    });
  }

  // Trigger EXPORT_DEBUG_LOGS immediately without waiting for debounce timer
  const exported = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  assert.equal(exported.ok, true);
  const report = exported.report as {
    schemaVersion: number;
    storageStats: { debugLogCount: number };
    entries: Array<{ event: string; source: string }>;
  };
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.storageStats.debugLogCount, report.entries.length);
  assert.equal(exported.count, report.entries.length);

  const events = new Set(report.entries.map((e) => e.event));
  for (let i = 1; i <= 5; i += 1) {
    assert.ok(events.has(`bg.burst_${i}`), `Missing bg.burst_${i} in exported report`);
  }
  for (let i = 1; i <= 3; i += 1) {
    assert.ok(events.has(`popup.burst_${i}`), `Missing popup.burst_${i} in exported report`);
  }

  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes(secretKey), false, 'Exported report must redact Google API key');
  assert.equal(serialized.includes('secretBearerValue9876543210'), false, 'Exported report must redact Bearer token');
  assert.equal(serialized.includes('popupSecretToken999999999'), false, 'Exported report must redact popup authorization');

  // Seed buffered entries + pending flush timer + popupFallbackDebugLogs, then CLEAR_DEBUG_LOGS
  appendDebugLog('warn', 'poll', 'bg.buffered_before_clear', { k: 'v' });
  store.popupFallbackDebugLogs = [
    { ts: new Date().toISOString(), level: 'warn', source: 'popup', event: 'popup.bg_timeout', detail: { error: 'TIMEOUT' } },
  ];
  assert.ok((vm.runInContext('debugLogBuffer.length', sandbox) as number) > 0);
  assert.notEqual(vm.runInContext('debugLogFlushTimer', sandbox), null);

  const clearRes = await sendMessage({ type: 'CLEAR_DEBUG_LOGS' });
  assert.equal(clearRes.ok, true);
  assert.deepEqual(store.debugLogs, []);
  assert.equal(store.debugLogCount, 0);
  assert.deepEqual(store.popupFallbackDebugLogs, []);
  assert.equal(vm.runInContext('debugLogBuffer.length', sandbox), 0);
  assert.equal(vm.runInContext('debugLogFlushTimer', sandbox), null);

  // Wait past the 500ms debounce window to confirm no stale timer writes anything back
  await new Promise((r) => setTimeout(r, 550));
  assert.deepEqual(store.debugLogs, []);
  assert.deepEqual(store.popupFallbackDebugLogs, []);
});

test('popup logging during background timeout records redacted entries in popupFallbackDebugLogs (capped at 50) without overwriting concurrent debugLogs writes, and next export merges them', async () => {
  const files = buildExtensionFiles();
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const popupHtml = files.find((f) => f.path === 'popup.html')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;

  // Shared storage backing both background.js and popup.js
  const { sendMessage, sandbox, store } = bootBackgroundSandbox(files);
  await new Promise((r) => setTimeout(r, 20));

  const secretKey = 'AI' + 'zaSyPopupFallbackSecretKey777';
  await sendMessage({ type: 'UPDATE_SETTINGS', settings: { debugMode: true } });

  // Background writes concurrent entries to debugLogs
  const appendDebugLog = sandbox.appendDebugLog as (
    level: string,
    source: string,
    event: string,
    detail?: unknown,
  ) => Promise<void>;
  appendDebugLog('info', 'poll', 'bg.concurrent_write', { ok: true });
  await (vm.runInContext('flushDebugLogs()', sandbox) as Promise<void>);
  const bgLogsBeforePopup = structuredClone(store.debugLogs) as Array<{ event: string }>;
  assert.ok(bgLogsBeforePopup.some((e) => e.event === 'bg.concurrent_write'));

  // Boot popup.js with simulated background failure/timeout
  const makeEl = (id = '') => ({
    id,
    checked: false,
    disabled: false,
    hidden: false,
    textContent: '',
    innerHTML: '',
    className: '',
    dataset: {} as Record<string, string>,
    addEventListener: () => {},
    appendChild: () => {},
  });
  const elements = new Map<string, ReturnType<typeof makeEl>>();
  for (const m of popupHtml.matchAll(/id="([^"]+)"/g)) {
    elements.set(m[1], makeEl(m[1]));
  }

  let popupWroteDebugLogsKey = false;
  const popupCtx: Record<string, unknown> = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Promise,
    requestAnimationFrame: (cb: () => void) => cb(),
    navigator: { language: 'en-US' },
    window: { addEventListener: () => {} },
    document: {
      title: '',
      documentElement: { lang: 'zh-CN' },
      getElementById: (id: string) => elements.get(id) || makeEl(id),
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      createTextNode: (t: string) => ({ textContent: t }),
    },
    chrome: {
      i18n: { getUILanguage: () => 'en-US' },
      storage: {
        local: {
          get: async (keys: string[]) => {
            const out: Record<string, unknown> = {};
            for (const k of keys) if (k in store) out[k] = structuredClone(store[k]);
            return out;
          },
          set: async (patch: Record<string, unknown>) => {
            if ('debugLogs' in patch) popupWroteDebugLogsKey = true;
            for (const [k, v] of Object.entries(patch)) store[k] = structuredClone(v);
          },
        },
      },
      runtime: {
        getURL: (p: string) => `chrome-extension://test/${p}`,
        sendMessage: async () => {
          throw new Error('TIMEOUT');
        },
      },
      tabs: { create: () => {} },
    },
  };
  popupCtx.globalThis = popupCtx;
  const ctx = vm.createContext(popupCtx);
  vm.runInContext(i18nJs, ctx, { filename: 'i18n.js' });
  vm.runInContext(popupJs, ctx, { filename: 'popup.js' });
  await new Promise((r) => setTimeout(r, 40));

  // Verify popup.bg_timeout was recorded in popupFallbackDebugLogs without touching debugLogs
  assert.equal(popupWroteDebugLogsKey, false, 'popup.js must never overwrite debugLogs during background timeout');
  const logPopupDebugDirectly = ctx.logPopupDebugDirectly as (
    level: string,
    event: string,
    detail?: unknown,
    durationMs?: number | null,
  ) => Promise<void>;

  // Also test redaction + 50-entry cap on popupFallbackDebugLogs
  await logPopupDebugDirectly('warn', 'popup.bg_timeout', {
    apiKey: secretKey,
    error: `Failed with ${secretKey} Bearer secretPopupFallback123456`,
  });
  for (let i = 0; i < 55; i += 1) {
    await logPopupDebugDirectly('warn', 'popup.bg_fail', { idx: i });
  }
  const fallbackLogs = store.popupFallbackDebugLogs as Array<{ event: string; detail?: Record<string, unknown> }>;
  assert.equal(fallbackLogs.length, 50, 'popupFallbackDebugLogs must be capped at 50 entries');
  assert.equal(JSON.stringify(fallbackLogs).includes(secretKey), false, 'Fallback entries must be redacted before storage');
  assert.equal(
    JSON.stringify(fallbackLogs).includes('secretPopupFallback123456'),
    false,
    'Fallback entries must redact Bearer tokens before storage',
  );

  // Add one fresh popup.bg_timeout entry with a secret to verify it merges into EXPORT_DEBUG_LOGS
  await logPopupDebugDirectly('warn', 'popup.bg_timeout', {
    marker: 'timeout_merge_check',
    apiKey: secretKey,
  });

  // Concurrent background debugLogs remained intact before merge
  assert.deepEqual(store.debugLogs, bgLogsBeforePopup);

  // Next EXPORT_DEBUG_LOGS merges popupFallbackDebugLogs into debugLogs and clears popupFallbackDebugLogs
  const exported = await sendMessage({ type: 'EXPORT_DEBUG_LOGS' });
  assert.equal(exported.ok, true);
  const report = exported.report as {
    storageStats: { debugLogCount: number };
    entries: Array<{ event: string; detail?: { marker?: string; apiKey?: string } }>;
  };
  assert.equal(report.storageStats.debugLogCount, report.entries.length);
  assert.ok(report.entries.some((e) => e.event === 'bg.concurrent_write'), 'Concurrent background entry must not be lost');
  const mergedTimeout = report.entries.find((e) => e.detail?.marker === 'timeout_merge_check');
  assert.ok(mergedTimeout, 'Fallback popup.bg_timeout entry must appear in next EXPORT_DEBUG_LOGS');
  assert.equal(mergedTimeout!.detail?.apiKey, '[REDACTED]');
  assert.deepEqual(store.popupFallbackDebugLogs, [], 'popupFallbackDebugLogs must be cleared after merge');
});


