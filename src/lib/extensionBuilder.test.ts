import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildExtensionFiles } from './extensionBuilder';
import { CWS_LAUNCH_KIT } from './cwsLaunchKit';
import { generateShieldIconPng } from './pngIcon';

test('buildExtensionFiles produces a v1.1.2 multi-provider i18n BYOK MV3 extension with zero hardcoded API keys', () => {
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
  assert.equal(files.length, 17, 'Expected 17 source files in v1.1.2 extension');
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
  assert.equal(manifest.version, '1.1.2');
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
      init?: { method?: string; headers?: Record<string, string>; body?: string },
    ) => Promise<{
      ok: boolean;
      status: number;
      headers?: { get?: (k: string) => string | null };
      json: () => Promise<unknown>;
      text?: () => Promise<string>;
    }>;
    cookiesHandler?: (query: { domain?: string; name?: string; url?: string }) => Array<{ name: string; value: string; domain?: string }>;
    tabsQueryHandler?: (query: { url?: string | string[] }) => Array<{ id: number; active?: boolean; discarded?: boolean; windowId?: number }>;
  } = {},
) {
  const i18nJs = files.find((f) => f.path === 'i18n.js')!.content;
  const backgroundJs = files.find((f) => f.path === 'background.js')!.content;
  const store: Record<string, unknown> = {};
  let messageListener: MessageListener | null = null;
  let installedListener: ((details: { reason: string }) => unknown) | null = null;
  let alarmListener: ((alarm: { name: string }) => unknown) | null = null;
  const alarmsStore = new Map<string, { name: string; periodInMinutes?: number; delayInMinutes?: number }>();
  const alarmHistory: Array<{ action: 'clear' | 'create'; name: string; info?: Record<string, unknown> }> = [];
  const createdTabs: Array<{ url?: string }> = [];
  const dnrRulesAdded: Array<{
    id: number;
    condition: { urlFilter?: string; initiatorDomains?: string[]; resourceTypes?: string[] };
  }> = [];

  let tabSendMessageCalls = 0;
  let fetchCalls = 0;

  const chromeMock = {
    i18n: { getUILanguage: () => 'en-US' },
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          const out: Record<string, unknown> = {};
          for (const k of list) {
            if (k in store) out[k] = structuredClone(store[k]);
          }
          return out;
        },
        set: async (patch: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(patch)) {
            store[k] = structuredClone(v);
          }
        },
      },
    },
    cookies: {
      get: async (query: { url?: string; name?: string }) => {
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
      onStartup: { addListener: () => {} },
      onMessage: {
        addListener: (fn: MessageListener) => {
          messageListener = fn;
        },
      },
    },
  };

  const sandbox: Record<string, unknown> = {
    chrome: chromeMock,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    console,
    fetch: async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
      fetchCalls += 1;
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

  const triggerAlarm = async (name = 'MULTI_PLATFORM_GUARD_POLL') => {
    assert.ok(alarmListener, 'background.js must register chrome.alarms.onAlarm listener');
    await alarmListener!({ name });
  };

  return {
    sendMessage,
    store,
    createdTabs,
    dnrRulesAdded,
    alarmHistory,
    triggerInstalled,
    triggerAlarm,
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
  assert.equal(dnrRulesAdded.length, 7);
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
