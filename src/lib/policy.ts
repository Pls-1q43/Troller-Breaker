import {
  PLATFORM_META,
  type ActionStatus,
  type DecisionBreakdown,
  type DecisionProviderId,
  type DecisionProviderSettings,
  type ExtensionLanguage,
  type GuardPolicyConfig,
  type PlatformConfigMap,
  type PlatformId,
  type PolicyEvaluationResult,
  type PotentialTrollEntry,
  type UnfriendlyCategory,
  type WeiboCommentItem,
} from './types';

export const POTENTIAL_TROLL_MIN_EXCLUSIVE = 3; // 超过 3 次（即 ≥ 4 次）自动进入潜在喷子列表

export const GEMINI_DECISION_PRIMARY_MODEL = 'gemini-decision-2';
export const GEMINI_DECISION_FALLBACK_MODEL = 'gemini-decision-1';

export function resolveGeminiDecisionModelChain(
  configuredModel?: string,
  skipPrimary = false,
): string[] {
  const cleaned = String(configuredModel || '').trim();
  const normalized = cleaned.toLowerCase();
  if (!cleaned || normalized === 'gemini-decision' || normalized === GEMINI_DECISION_PRIMARY_MODEL) {
    return skipPrimary
      ? [GEMINI_DECISION_FALLBACK_MODEL]
      : [GEMINI_DECISION_PRIMARY_MODEL, GEMINI_DECISION_FALLBACK_MODEL];
  }
  return [cleaned];
}

export function isGeminiQuotaExhaustedError(
  status?: number,
  message?: string,
  errorStatus?: string,
): boolean {
  if (status === 429) return true;
  if (String(errorStatus || '').toUpperCase() === 'RESOURCE_EXHAUSTED') return true;
  return /resource_exhausted|quota|rate.?limit|limit.?exceeded|too many requests|exhausted/i.test(
    String(message || ''),
  );
}

export function shouldFallbackGeminiDecisionModel(
  status?: number,
  message?: string,
  errorStatus?: string,
): boolean {
  if (isGeminiQuotaExhaustedError(status, message, errorStatus)) return true;
  if (status === 404) return true;
  if (String(errorStatus || '').toUpperCase() === 'NOT_FOUND') return true;
  return /not.?found|model.+not.+found|unsupported model/i.test(String(message || ''));
}

export const DEFAULT_DECISION_PROVIDERS: DecisionProviderSettings = {
  activeProvider: 'gemini',
  providers: {
    gemini: {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: GEMINI_DECISION_PRIMARY_MODEL,
    },
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-6-luna',
    },
    jev: {
      baseUrl: 'https://api.typesafe.ai/v1',
      model: 'jev-latest',
    },
  },
};

export const DECISION_PROVIDER_META: Record<
  DecisionProviderId,
  { label: string; endpointSuffix: string; defaultBaseUrl: string; defaultModel: string }
> = {
  gemini: {
    label: 'Gemini Decision (Google)',
    endpointSuffix: '/decisions',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: GEMINI_DECISION_PRIMARY_MODEL,
  },
  openai: {
    label: 'OpenAI Decisions API',
    endpointSuffix: '/decisions',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-6-luna',
  },
  jev: {
    label: 'Jev / System One (TypeSafe AI)',
    endpointSuffix: '/systemone',
    defaultBaseUrl: 'https://api.typesafe.ai/v1',
    defaultModel: 'jev-latest',
  },
};

export function isValidDecisionProviderId(value: unknown): value is DecisionProviderId {
  return value === 'gemini' || value === 'openai' || value === 'jev';
}

export function normalizeExtensionLanguage(value: unknown): ExtensionLanguage {
  if (
    value === 'zh' ||
    value === 'zh-TW' ||
    value === 'en' ||
    value === 'vi' ||
    value === 'ja' ||
    value === 'ko' ||
    value === 'auto'
  ) {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase().replace(/_/g, '-');
    if (
      lower === 'zh-tw' ||
      lower === 'zh-hk' ||
      lower === 'zh-mo' ||
      lower === 'zh-hant' ||
      lower.startsWith('zh-hant-')
    ) {
      return 'zh-TW';
    }
    if (lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans' || lower.startsWith('zh-hans-')) {
      return 'zh';
    }
    if (lower === 'vi' || lower.startsWith('vi-')) return 'vi';
    if (lower === 'ja' || lower.startsWith('ja-')) return 'ja';
    if (lower === 'ko' || lower.startsWith('ko-')) return 'ko';
    if (lower === 'en' || lower.startsWith('en-')) return 'en';
  }
  return 'auto';
}

export function normalizeDecisionProviderSettings(
  raw: Partial<DecisionProviderSettings> | undefined,
): DecisionProviderSettings {
  const activeProvider: DecisionProviderId = isValidDecisionProviderId(raw?.activeProvider)
    ? raw.activeProvider
    : DEFAULT_DECISION_PROVIDERS.activeProvider;

  const normOne = (id: DecisionProviderId) => {
    const def = DEFAULT_DECISION_PROVIDERS.providers[id];
    const src = raw?.providers?.[id];
    const baseUrl =
      typeof src?.baseUrl === 'string' && src.baseUrl.trim()
        ? src.baseUrl.trim().replace(/\/+$/, '')
        : def.baseUrl;
    const model =
      typeof src?.model === 'string' && src.model.trim() ? src.model.trim() : def.model;
    return { baseUrl, model };
  };

  return {
    activeProvider,
    providers: {
      gemini: normOne('gemini'),
      openai: normOne('openai'),
      jev: normOne('jev'),
    },
  };
}

export function resolveProviderEndpoint(
  providerId: DecisionProviderId,
  baseUrl: string,
): string {
  const def = DECISION_PROVIDER_META[providerId] ?? DECISION_PROVIDER_META.gemini;
  const cleaned = (baseUrl || def.defaultBaseUrl).trim().replace(/\/+$/, '');
  if (providerId === 'jev') {
    if (cleaned.endsWith('/systemone') || cleaned.endsWith('/decisions')) return cleaned;
    return `${cleaned}/systemone`;
  }
  if (cleaned.endsWith('/decisions')) return cleaned;
  return `${cleaned}/decisions`;
}

export const DEFAULT_PLATFORM_CONFIGS: PlatformConfigMap = {
  weibo: { enabled: true, mode: 'auto' },
  x: { enabled: true, mode: 'auto' },
  jike: { enabled: true, mode: 'auto' },
  threads: { enabled: true, mode: 'auto' },
};

export const DEFAULT_POLICY_CONFIG: GuardPolicyConfig = {
  enabled: true,
  dryRun: false,
  platforms: {
    weibo: { ...DEFAULT_PLATFORM_CONFIGS.weibo },
    x: { ...DEFAULT_PLATFORM_CONFIGS.x },
    jike: { ...DEFAULT_PLATFORM_CONFIGS.jike },
    threads: { ...DEFAULT_PLATFORM_CONFIGS.threads },
  },
  language: 'auto',
  decisionProvider: {
    activeProvider: DEFAULT_DECISION_PROVIDERS.activeProvider,
    providers: {
      gemini: { ...DEFAULT_DECISION_PROVIDERS.providers.gemini },
      openai: { ...DEFAULT_DECISION_PROVIDERS.providers.openai },
      jev: { ...DEFAULT_DECISION_PROVIDERS.providers.jev },
    },
  },
  unfriendlyThreshold: 0.72,
  minHostilityScore: 1.25,
  pollIntervalMinutes: 5,
  recentWindowHours: 24,
  notifyOnDelete: true,
  autoWhitelistSelf: true,
  debugMode: false,
  selfAccounts: {
    weibo: { name: '博主本人', uid: '1000000001' },
    x: { name: 'owner_handle', uid: '1000000002' },
    jike: { name: '即刻本人', uid: 'jk_self_01' },
    threads: { name: 'threads_self', uid: '1000000004' },
  },
  targetCategories: [
    'nitpicking',
    'rhetorical_attack',
    'provocation',
    'insult_abuse',
    'sarcasm_mockery',
  ],
  whitelistUsers: ['微博小秘书', '产品研发阿哲', 'alex_dev'],
};

export function isValidPlatformId(value: unknown): value is PlatformId {
  return value === 'weibo' || value === 'x' || value === 'jike' || value === 'threads';
}

export function normalizePlatformConfigs(
  rawPlatforms: Partial<PlatformConfigMap> | undefined,
  legacyDryRun?: boolean,
): PlatformConfigMap {
  const fallbackMode = legacyDryRun ? 'spare' : 'auto';
  const buildOne = (id: PlatformId) => {
    const incoming = rawPlatforms?.[id];
    const mode =
      incoming?.mode === 'spare' || incoming?.mode === 'auto'
        ? incoming.mode
        : fallbackMode;
    const enabled =
      typeof incoming?.enabled === 'boolean'
        ? incoming.enabled
        : DEFAULT_PLATFORM_CONFIGS[id].enabled;
    return { enabled, mode };
  };
  return {
    weibo: buildOne('weibo'),
    x: buildOne('x'),
    jike: buildOne('jike'),
    threads: buildOne('threads'),
  };
}

/**
 * Clamp decision probability threshold strictly inside (0.01, 0.99)
 * per Gemini Decision calibration guidelines.
 */
export function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_POLICY_CONFIG.unfriendlyThreshold;
  return Math.min(0.95, Math.max(0.1, Math.round(value * 100) / 100));
}

export function buildNormalizedWhitelistSet(
  whitelistUsers: readonly string[] | Set<string>,
): Set<string> {
  if (whitelistUsers instanceof Set) return whitelistUsers;
  const normalized = new Set<string>();
  for (const entry of whitelistUsers || []) {
    const clean = entry.trim().replace(/^@/, '').toLowerCase();
    if (clean) normalized.add(clean);
  }
  return normalized;
}

export function isUserWhitelisted(
  comment: Pick<WeiboCommentItem, 'authorName' | 'authorUid'>,
  whitelistUsers: string[] | Set<string>,
): boolean {
  const normalized =
    whitelistUsers instanceof Set ? whitelistUsers : buildNormalizedWhitelistSet(whitelistUsers);
  if (normalized.size === 0) return false;
  const name = comment.authorName.trim().replace(/^@/, '').toLowerCase();
  const uid = comment.authorUid.trim().toLowerCase();
  return (name.length > 0 && normalized.has(name)) || (uid.length > 0 && normalized.has(uid));
}

/**
 * Resolve effective mode for a given platform.
 * Supports both new `policy.platforms[platform].mode` and legacy `policy.dryRun`.
 */
export function resolvePlatformMode(
  policy: GuardPolicyConfig,
  platform: PlatformId,
): 'auto' | 'spare' {
  const cfg = policy.platforms?.[platform];
  if (cfg && (cfg.mode === 'auto' || cfg.mode === 'spare')) {
    return cfg.mode;
  }
  return policy.dryRun ? 'spare' : 'auto';
}

export function isSelfAccountComment(
  comment: Pick<WeiboCommentItem, 'authorName' | 'authorUid'> & { platform?: PlatformId },
  policy: Pick<GuardPolicyConfig, 'autoWhitelistSelf' | 'selfAccounts'>,
): boolean {
  if (policy.autoWhitelistSelf === false) return false;
  const platform: PlatformId = isValidPlatformId(comment.platform) ? comment.platform : 'weibo';
  const self = policy.selfAccounts?.[platform];
  if (!self) return false;
  const selfUid = (self.uid ?? '').trim().toLowerCase();
  const selfName = (self.name ?? '').trim().replace(/^@/, '').toLowerCase();
  const authorUid = comment.authorUid.trim().toLowerCase();
  const authorName = comment.authorName.trim().replace(/^@/, '').toLowerCase();
  if (selfUid && authorUid && selfUid === authorUid) return true;
  if (selfName && authorName && selfName === authorName) return true;
  return false;
}

/**
 * Pure policy engine combining calibrated Gemini Decision signals
 * (noul probability, choice category, rubric hostility score) with per-platform
 * enforcement rules (Weibo: delete, X: Hide reply, Jike: Collapse & Mute) and Flag Only mode (标记模式).
 */
export function evaluateDecisionPolicy(
  comment: Pick<WeiboCommentItem, 'authorName' | 'authorUid'> & { platform?: PlatformId },
  decision: Pick<DecisionBreakdown, 'isUnfriendlyProb' | 'category' | 'hostilityScore'>,
  policy: GuardPolicyConfig,
): PolicyEvaluationResult {
  const platform: PlatformId = isValidPlatformId(comment.platform) ? comment.platform : 'weibo';

  if (isSelfAccountComment(comment, policy)) {
    return {
      shouldDelete: false,
      shouldHide: false,
      shouldCollapseAndMute: false,
      enforcementAction: 'none',
      actionStatus: 'whitelisted',
      reason: '本人账号，已自动跳过检测',
    };
  }

  if (isUserWhitelisted(comment, policy.whitelistUsers)) {
    return {
      shouldDelete: false,
      shouldHide: false,
      shouldCollapseAndMute: false,
      enforcementAction: 'none',
      actionStatus: 'whitelisted',
      reason: '白名单账号，已自动跳过',
    };
  }

  const threshold = clampThreshold(policy.unfriendlyThreshold);
  const meetsProbability = decision.isUnfriendlyProb >= threshold;
  const meetsHostility = decision.hostilityScore >= policy.minHostilityScore;
  const isTargetCategory =
    decision.category !== 'friendly' &&
    decision.category !== 'other' &&
    policy.targetCategories.includes(decision.category);

  const strongUnfriendlySignal =
    meetsProbability &&
    meetsHostility &&
    (isTargetCategory || decision.isUnfriendlyProb >= Math.min(0.96, threshold + 0.12));

  if (!strongUnfriendlySignal) {
    if (!meetsProbability) {
      return {
        shouldDelete: false,
        shouldHide: false,
        shouldCollapseAndMute: false,
        enforcementAction: 'none',
        actionStatus: 'kept',
        reason: `不友善概率 ${(decision.isUnfriendlyProb * 100).toFixed(1)}% 低于触发阈值 ${(threshold * 100).toFixed(0)}%`,
      };
    }
    if (!meetsHostility) {
      return {
        shouldDelete: false,
        shouldHide: false,
        shouldCollapseAndMute: false,
        enforcementAction: 'none',
        actionStatus: 'kept',
        reason: `敌意分 ${decision.hostilityScore.toFixed(2)}/3.00 低于最低门槛 ${policy.minHostilityScore.toFixed(2)}`,
      };
    }
    return {
      shouldDelete: false,
      shouldHide: false,
      shouldCollapseAndMute: false,
      enforcementAction: 'none',
      actionStatus: 'kept',
      reason: '该评论类型未勾选拦截',
    };
  }

  const mode = resolvePlatformMode(policy, platform);
  if (mode === 'spare') {
    const actionHint =
      platform === 'x'
        ? '手动隐藏回复'
        : platform === 'jike'
          ? '手动折叠并设为不再通知'
          : platform === 'threads'
            ? '手动对所有人隐藏'
            : '手动删除';
    return {
      shouldDelete: false,
      shouldHide: false,
      shouldCollapseAndMute: false,
      enforcementAction: 'none',
      actionStatus: 'dry_run_flagged',
      reason: `${PLATFORM_META[platform].label}当前为标记模式（不友善 ${(decision.isUnfriendlyProb * 100).toFixed(1)}%，敌意 ${decision.hostilityScore.toFixed(2)}），已标记在队列中等待${actionHint}`,
    };
  }

  if (platform === 'x') {
    return {
      shouldDelete: false,
      shouldHide: true,
      shouldCollapseAndMute: false,
      enforcementAction: 'hide_reply',
      actionStatus: 'hidden',
      reason: `判定为不友善（${(decision.isUnfriendlyProb * 100).toFixed(1)}%，敌意 ${decision.hostilityScore.toFixed(2)}），已自动隐藏该 X 回复`,
    };
  }

  if (platform === 'jike') {
    return {
      shouldDelete: false,
      shouldHide: false,
      shouldCollapseAndMute: true,
      enforcementAction: 'collapse_and_mute',
      actionStatus: 'collapsed',
      reason: `判定为不友善（${(decision.isUnfriendlyProb * 100).toFixed(1)}%，敌意 ${decision.hostilityScore.toFixed(2)}），已自动折叠并设为不再通知`,
    };
  }

  if (platform === 'threads') {
    return {
      shouldDelete: false,
      shouldHide: true,
      shouldCollapseAndMute: false,
      enforcementAction: 'hide_for_everyone',
      actionStatus: 'hidden',
      reason: `判定为不友善（${(decision.isUnfriendlyProb * 100).toFixed(1)}%，敌意 ${decision.hostilityScore.toFixed(2)}），已自动对该 Threads 回复执行对所有人隐藏 (Hide for everyone)`,
    };
  }

  return {
    shouldDelete: true,
    shouldHide: false,
    shouldCollapseAndMute: false,
    enforcementAction: 'delete',
    actionStatus: 'deleted',
    reason: `判定为不友善（${(decision.isUnfriendlyProb * 100).toFixed(1)}%，敌意 ${decision.hostilityScore.toFixed(2)}），已自动删除`,
  };
}

/**
 * Strip Weibo/HTML tags (emoji <img>, @mention <a>, etc.) into clean plain text for classification.
 */
export function stripWeiboHtml(raw: string): string {
  return raw
    .replace(/<img[^>]*alt=["']([^"']+)["'][^>]*>/gi, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Allow only valid http(s) URLs so untrusted payloads can never inject javascript: links.
 */
export function sanitizeHttpUrl(raw?: string | null): string | undefined {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

const SENSITIVE_DEBUG_KEY_RE =
  /api[-_]?key|authorization|cookie|token|secret|password|xsrf|ct0|^sub$|^sup$/i;
const GOOG_KEY_SCRUB_RE = new RegExp('AI' + 'za[A-Za-z0-9_-]{10,}', 'g');
const SK_KEY_SCRUB_RE = new RegExp('sk-[A-Za-z0-9_-]{12,}', 'g');
const BEARER_SCRUB_RE = /Bearer\s+[A-Za-z0-9._~+/=-]{12,}/gi;

/**
 * Recursively redact sensitive keys (API keys, tokens, cookies, CSRF secrets) and
 * secret-like string tokens so exported diagnostic reports can be shared safely.
 */
export function sanitizeDebugPayload(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') {
    const scrubbed = value
      .replace(GOOG_KEY_SCRUB_RE, '[REDACTED_KEY]')
      .replace(SK_KEY_SCRUB_RE, '[REDACTED_KEY]')
      .replace(BEARER_SCRUB_RE, 'Bearer [REDACTED]');
    return scrubbed.length > 600 ? `${scrubbed.slice(0, 600)}…` : scrubbed;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 60).map((item) => sanitizeDebugPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_DEBUG_KEY_RE.test(k) && typeof v !== 'boolean') {
        out[k] = v ? '[REDACTED]' : '';
      } else {
        out[k] = sanitizeDebugPayload(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Build a sanitized diagnostic snapshot from Web Console state for bug reporting.
 */
export function buildConsoleDiagnosticReport(
  policy: GuardPolicyConfig,
  comments: WeiboCommentItem[],
) {
  const statusCounts: Record<string, number> = {};
  const platformCounts: Record<string, number> = { weibo: 0, x: 0, jike: 0, threads: 0 };
  for (const c of comments) {
    statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
    const p = isValidPlatformId(c.platform) ? c.platform : 'weibo';
    platformCounts[p] = (platformCounts[p] || 0) + 1;
  }

  return sanitizeDebugPayload({
    schemaVersion: 1,
    source: 'troller-breaker-web-console',
    exportedAt: new Date().toISOString(),
    debugMode: Boolean(policy.debugMode),
    policySummary: {
      enabled: policy.enabled,
      language: policy.language,
      activeProvider: policy.decisionProvider.activeProvider,
      providers: {
        gemini: {
          model: policy.decisionProvider.providers.gemini.model,
          baseUrl: policy.decisionProvider.providers.gemini.baseUrl,
          hasApiKey: Boolean(policy.decisionProvider.providers.gemini.apiKey),
        },
        openai: {
          model: policy.decisionProvider.providers.openai.model,
          baseUrl: policy.decisionProvider.providers.openai.baseUrl,
          hasApiKey: Boolean(policy.decisionProvider.providers.openai.apiKey),
        },
        jev: {
          model: policy.decisionProvider.providers.jev.model,
          baseUrl: policy.decisionProvider.providers.jev.baseUrl,
          hasApiKey: Boolean(policy.decisionProvider.providers.jev.apiKey),
        },
      },
      platforms: policy.platforms,
      unfriendlyThreshold: policy.unfriendlyThreshold,
      minHostilityScore: policy.minHostilityScore,
      pollIntervalMinutes: policy.pollIntervalMinutes,
      recentWindowHours: policy.recentWindowHours,
      autoWhitelistSelf: policy.autoWhitelistSelf,
      whitelistCount: policy.whitelistUsers.length,
    },
    queueStats: {
      total: comments.length,
      byPlatform: platformCounts,
      byStatus: statusCounts,
    },
    recentComments: comments.slice(0, 20).map((c) => ({
      id: c.id,
      platform: c.platform,
      status: c.status,
      createdAt: c.createdAt,
      hasDecision: Boolean(c.decision),
      latencyMs: c.decision?.latencyMs ?? null,
      category: c.decision?.category ?? null,
      errorMessage: c.errorMessage ?? null,
    })),
  });
}

export const BATCH_CLEAN_CHUNK_SIZE = 10;
export const BATCH_CLEAN_DELAY_MS = 3000;

/**
 * Determine whether a comment should be treated as friendly/safe so batch cleanup
 * can prompt for explicit confirmation before touching it.
 */
export function isFriendlyCommentItem(
  item: Pick<WeiboCommentItem, 'status' | 'decision'>,
  unfriendlyThreshold = DEFAULT_POLICY_CONFIG.unfriendlyThreshold,
): boolean {
  if (item.status === 'kept' || item.status === 'whitelisted' || item.status === 'restored') {
    return true;
  }
  if (item.status === 'dry_run_flagged') {
    return false;
  }
  if (item.decision) {
    if (item.decision.category === 'friendly') return true;
    if (item.decision.isUnfriendlyProb < unfriendlyThreshold) return true;
  }
  return false;
}

/**
 * Split a list into fixed-size batches (default 10) for rate-limited batch cleanup.
 */
export function chunkArray<T>(items: T[], chunkSize = BATCH_CLEAN_CHUNK_SIZE): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const size = Math.max(1, Math.floor(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export interface RawWeiboCmtRecord {
  id?: string | number;
  idstr?: string;
  text?: string;
  text_raw?: string;
  created_at?: string;
  source?: string;
  user?: {
    id?: string | number;
    idstr?: string;
    screen_name?: string;
    verified?: boolean;
  };
  status?: {
    id?: string | number;
    idstr?: string;
    mid?: string;
    mblogid?: string;
    text_raw?: string;
    text?: string;
    user?: {
      id?: string | number;
      idstr?: string;
    };
  };
}

/**
 * Parse Weibo `/ajax/message/cmt` response JSON into normalized comments
 * and filter out already-seen comment IDs or items outside the configured recent window.
 */
export function parseWeiboCommentPayload(
  payload: { data?: { comments?: RawWeiboCmtRecord[] }; comments?: RawWeiboCmtRecord[] },
  seenIds: Set<string>,
  nowMs: number,
  recentWindowHours: number,
): WeiboCommentItem[] {
  const rawList = payload?.data?.comments ?? payload?.comments ?? [];
  if (!Array.isArray(rawList)) return [];

  const cutoffMs = nowMs - Math.max(1, recentWindowHours) * 3600 * 1000;
  const parsed: WeiboCommentItem[] = [];

  for (const item of rawList) {
    const id = String(item.idstr ?? item.id ?? '').trim();
    if (!id || seenIds.has(id) || seenIds.has(`weibo:${id}`)) continue;

    const createdMs = item.created_at ? Date.parse(item.created_at) : nowMs;
    if (Number.isFinite(createdMs) && createdMs < cutoffMs) continue;

    const text = stripWeiboHtml(item.text_raw ?? item.text ?? '');
    if (!text) continue;

    const postExcerpt = stripWeiboHtml(item.status?.text_raw ?? item.status?.text ?? '').slice(
      0,
      140,
    );
    const postUid = String(item.status?.user?.idstr ?? item.status?.user?.id ?? '').trim();
    const postMblogid = String(item.status?.mblogid ?? '').trim();
    const postMid = String(item.status?.idstr ?? item.status?.mid ?? item.status?.id ?? '').trim();
    const postUrl =
      postUid && postMblogid
        ? `https://weibo.com/${encodeURIComponent(postUid)}/${encodeURIComponent(postMblogid)}`
        : postMid
          ? `https://weibo.com/detail/${encodeURIComponent(postMid)}`
          : undefined;

    parsed.push({
      id,
      platform: 'weibo',
      authorName: item.user?.screen_name?.trim() || '微博用户',
      authorUid: String(item.user?.idstr ?? item.user?.id ?? ''),
      authorVerified: Boolean(item.user?.verified),
      text,
      postExcerpt: postExcerpt || '（未获取到原微博正文）',
      postUrl,
      createdAt: Number.isFinite(createdMs)
        ? new Date(createdMs).toISOString()
        : new Date(nowMs).toISOString(),
      sourceLabel: stripWeiboHtml(item.source ?? '') || '微博客户端',
      status: 'pending',
    });
  }

  return parsed;
}

export interface RawXMentionsPayload {
  globalObjects?: {
    tweets?: Record<
      string,
      {
        id_str?: string;
        full_text?: string;
        text?: string;
        created_at?: string;
        user_id_str?: string;
        in_reply_to_status_id_str?: string | null;
        in_reply_to_user_id_str?: string | null;
        in_reply_to_screen_name?: string | null;
      }
    >;
    users?: Record<
      string,
      {
        id_str?: string;
        screen_name?: string;
        name?: string;
        verified?: boolean;
      }
    >;
  };
}

/**
 * Parse X `/i/api/2/notifications/mentions.json` payload into normalized received replies.
 */
export function parseXMentionsPayload(
  payload: RawXMentionsPayload,
  seenIds: Set<string>,
  nowMs: number,
  recentWindowHours: number,
  selfUserId?: string,
): WeiboCommentItem[] {
  const tweets = payload?.globalObjects?.tweets ?? {};
  const users = payload?.globalObjects?.users ?? {};
  const cutoffMs = nowMs - Math.max(1, recentWindowHours) * 3600 * 1000;
  const parsed: WeiboCommentItem[] = [];

  for (const tw of Object.values(tweets)) {
    const id = String(tw.id_str ?? '').trim();
    if (!id || seenIds.has(id) || seenIds.has(`x:${id}`)) continue;
    // Keep only replies to a tweet (Hide reply applies to replies under user's posts)
    if (!tw.in_reply_to_status_id_str) continue;
    if (selfUserId && tw.user_id_str === selfUserId) continue;

    const createdMs = tw.created_at ? Date.parse(tw.created_at) : nowMs;
    if (Number.isFinite(createdMs) && createdMs < cutoffMs) continue;

    const text = stripWeiboHtml(tw.full_text ?? tw.text ?? '');
    if (!text) continue;

    const author = tw.user_id_str ? users[tw.user_id_str] : undefined;
    const parentId = String(tw.in_reply_to_status_id_str ?? '').trim();
    const parentTweet = parentId ? tweets[parentId] : undefined;
    const parentAuthor = parentTweet?.user_id_str ? users[parentTweet.user_id_str] : undefined;
    const authorHandle = String(author?.screen_name ?? '').trim().replace(/^@/, '');
    const parentHandle = String(parentAuthor?.screen_name ?? tw.in_reply_to_screen_name ?? '')
      .trim()
      .replace(/^@/, '');

    const commentUrl = authorHandle
      ? `https://x.com/${encodeURIComponent(authorHandle)}/status/${encodeURIComponent(id)}`
      : `https://x.com/i/web/status/${encodeURIComponent(id)}`;
    const postUrl = parentId
      ? parentHandle
        ? `https://x.com/${encodeURIComponent(parentHandle)}/status/${encodeURIComponent(parentId)}`
        : `https://x.com/i/web/status/${encodeURIComponent(parentId)}`
      : undefined;

    parsed.push({
      id,
      platform: 'x',
      authorName: author?.screen_name || author?.name || 'X 用户',
      authorUid: String(tw.user_id_str ?? ''),
      authorVerified: Boolean(author?.verified),
      text,
      postExcerpt: stripWeiboHtml(parentTweet?.full_text ?? parentTweet?.text ?? '').slice(0, 140) ||
        `回复推文 #${tw.in_reply_to_status_id_str}`,
      postUrl,
      commentUrl,
      createdAt: Number.isFinite(createdMs)
        ? new Date(createdMs).toISOString()
        : new Date(nowMs).toISOString(),
      sourceLabel: 'X Replies',
      status: 'pending',
    });
  }

  return parsed.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export interface RawJikeNotificationsPayload {
  data?: Array<{
    id?: string;
    type?: string;
    createdAt?: string;
    actionItem?: {
      id?: string;
      type?: string;
      content?: string;
      targetId?: string;
      targetType?: string;
      linkUrl?: string;
      users?: Array<{
        username?: string;
        screenName?: string;
      }>;
    };
    referenceItem?: {
      id?: string;
      content?: string;
      type?: string;
      shareUrl?: string;
      linkUrl?: string;
    };
  }>;
}

/**
 * Parse Jike `/1.0/notifications/list` payload into normalized received comments.
 */
export function parseJikeNotificationsPayload(
  payload: RawJikeNotificationsPayload,
  seenIds: Set<string>,
  nowMs: number,
  recentWindowHours: number,
): WeiboCommentItem[] {
  const list = payload?.data ?? [];
  if (!Array.isArray(list)) return [];
  const cutoffMs = nowMs - Math.max(1, recentWindowHours) * 3600 * 1000;
  const parsed: WeiboCommentItem[] = [];

  for (const item of list) {
    const type = String(item.type ?? '').toUpperCase();
    if (!type.includes('COMMENT') && !type.includes('REPLY')) continue;

    const actionItem = item.actionItem;
    const id = String(actionItem?.id ?? '').trim();
    if (!id || seenIds.has(id) || seenIds.has(`jike:${id}`)) continue;

    const createdMs = item.createdAt ? Date.parse(item.createdAt) : nowMs;
    if (Number.isFinite(createdMs) && createdMs < cutoffMs) continue;

    const text = stripWeiboHtml(actionItem?.content ?? '');
    if (!text) continue;

    const user = actionItem?.users?.[0];
    const targetType = actionItem?.targetType || item.referenceItem?.type || 'ORIGINAL_POST';
    const targetId = String(actionItem?.targetId || item.referenceItem?.id || '').trim();
    const explicitPostUrl = sanitizeHttpUrl(
      item.referenceItem?.shareUrl || item.referenceItem?.linkUrl,
    );
    const postUrl =
      explicitPostUrl ||
      (targetId
        ? targetType.toUpperCase() === 'REPOST'
          ? `https://web.okjike.com/repost/${encodeURIComponent(targetId)}`
          : `https://web.okjike.com/originalPost/${encodeURIComponent(targetId)}`
        : undefined);
    const commentUrl = sanitizeHttpUrl(actionItem?.linkUrl);

    parsed.push({
      id,
      platform: 'jike',
      authorName: user?.screenName?.trim() || user?.username?.trim() || '即友',
      authorUid: String(user?.username ?? ''),
      text,
      postExcerpt: stripWeiboHtml(item.referenceItem?.content ?? '').slice(0, 140) || '（即刻动态）',
      postUrl,
      commentUrl,
      targetType,
      notificationId: item.id ? String(item.id) : undefined,
      targetId: targetId || undefined,
      createdAt: Number.isFinite(createdMs)
        ? new Date(createdMs).toISOString()
        : new Date(nowMs).toISOString(),
      sourceLabel: '即刻网页版',
      status: 'pending',
    });
  }

  return parsed;
}

export interface RawThreadsStoryItem {
  pk?: string | number;
  id?: string | number;
  story_type?: number | string;
  type?: number | string;
  notif_name?: string;
  code?: string;
  text?: string;
  caption?: { text?: string };
  taken_at?: number | string;
  created_at?: number | string;
  user?: {
    pk?: string | number;
    id?: string | number;
    username?: string;
    full_name?: string;
    is_verified?: boolean;
  };
  parent_post?: {
    id?: string | number;
    pk?: string | number;
    code?: string;
    text?: string;
    username?: string;
  };
  args?: {
    media_id?: string | number;
    target_media_id?: string | number;
    comment_id?: string | number;
    containing_thread_id?: string | number;
    root_post_id?: string | number;
    parent_media_id?: string | number;
    media_code?: string;
    parent_code?: string;
    destination?: string;
    profile_id?: string | number;
    profile_name?: string;
    username?: string;
    parent_username?: string;
    reply_text?: string;
    text?: string;
    rich_text?: string;
    context_text?: string;
    parent_text?: string;
    timestamp?: number | string;
    extra?: {
      reply_text?: string;
      parent_text?: string;
      media_id?: string | number;
      containing_thread_id?: string | number;
    };
  };
}

export interface RawThreadsActivityPayload {
  new_stories?: RawThreadsStoryItem[];
  old_stories?: RawThreadsStoryItem[];
  stories?: RawThreadsStoryItem[];
  items?: RawThreadsStoryItem[];
  replies?: RawThreadsStoryItem[];
  data?: {
    items?: RawThreadsStoryItem[];
    stories?: RawThreadsStoryItem[];
  };
}

function normalizeThreadsTimestampMs(raw: unknown, fallbackMs: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

/**
 * Parse Threads `/api/v1/text_feed/text_app_inbox/?feed_type=replies` or `/api/v1/news/inbox/`
 * payload into normalized received replies for moderation (Hide for everyone).
 */
export function parseThreadsActivityPayload(
  payload: RawThreadsActivityPayload,
  seenIds: Set<string>,
  nowMs: number,
  recentWindowHours: number,
  selfUserId?: string,
): WeiboCommentItem[] {
  const candidates: RawThreadsStoryItem[] = [
    ...(Array.isArray(payload?.new_stories) ? payload.new_stories : []),
    ...(Array.isArray(payload?.old_stories) ? payload.old_stories : []),
    ...(Array.isArray(payload?.stories) ? payload.stories : []),
    ...(Array.isArray(payload?.items) ? payload.items : []),
    ...(Array.isArray(payload?.replies) ? payload.replies : []),
    ...(Array.isArray(payload?.data?.items) ? payload.data.items : []),
    ...(Array.isArray(payload?.data?.stories) ? payload.data.stories : []),
  ];

  const cutoffMs = nowMs - Math.max(1, recentWindowHours) * 3600 * 1000;
  const parsed: WeiboCommentItem[] = [];
  const localSeen = new Set<string>();

  for (const item of candidates) {
    const args = item.args ?? {};
    const notifName = String(item.notif_name ?? item.type ?? item.story_type ?? '').toLowerCase();
    const destination = String(args.destination ?? '').toLowerCase();
    const hasExplicitReplyField = Boolean(
      args.reply_text || args.extra?.reply_text || item.caption?.text || item.text,
    );
    const isNonReplyNotification =
      !hasExplicitReplyField &&
      /(^|_)(like|liked|follow|followed|repost|reposted|quote_like|friend_joined)(_|$)/i.test(
        notifName,
      );
    if (isNonReplyNotification) continue;

    const looksLikeReply =
      hasExplicitReplyField ||
      notifName.includes('reply') ||
      notifName.includes('comment') ||
      notifName.includes('mention') ||
      destination.includes('reply') ||
      destination.includes('post');
    if (!looksLikeReply) continue;

    const rawId =
      args.media_id ??
      args.target_media_id ??
      args.comment_id ??
      args.extra?.media_id ??
      item.pk ??
      item.id ??
      '';
    const id = String(rawId).trim();
    if (!id || localSeen.has(id) || seenIds.has(id) || seenIds.has(`threads:${id}`)) continue;

    const authorUid = String(args.profile_id ?? item.user?.pk ?? item.user?.id ?? '').trim();
    if (selfUserId && authorUid && authorUid === selfUserId) continue;

    const createdMs = normalizeThreadsTimestampMs(
      args.timestamp ?? item.taken_at ?? item.created_at,
      nowMs,
    );
    if (Number.isFinite(createdMs) && createdMs < cutoffMs) continue;

    const rawText =
      args.reply_text ??
      args.extra?.reply_text ??
      item.caption?.text ??
      item.text ??
      args.text ??
      args.rich_text ??
      '';
    const text = stripWeiboHtml(String(rawText));
    if (!text) continue;

    const authorHandle = String(args.profile_name ?? args.username ?? item.user?.username ?? '')
      .trim()
      .replace(/^@/, '');
    const authorName = authorHandle || item.user?.full_name?.trim() || 'Threads 用户';

    const targetId = String(
      args.containing_thread_id ??
        args.parent_media_id ??
        args.root_post_id ??
        args.extra?.containing_thread_id ??
        item.parent_post?.pk ??
        item.parent_post?.id ??
        '',
    ).trim();

    const parentHandle = String(args.parent_username ?? item.parent_post?.username ?? '')
      .trim()
      .replace(/^@/, '');
    const parentCode = String(args.parent_code ?? item.parent_post?.code ?? '').trim();
    const replyCode = String(args.media_code ?? item.code ?? '').trim();

    const commentUrl = replyCode
      ? authorHandle
        ? `https://www.threads.com/@${encodeURIComponent(authorHandle)}/post/${encodeURIComponent(replyCode)}`
        : `https://www.threads.com/t/${encodeURIComponent(replyCode)}`
      : undefined;

    const postUrl = parentCode
      ? parentHandle
        ? `https://www.threads.com/@${encodeURIComponent(parentHandle)}/post/${encodeURIComponent(parentCode)}`
        : `https://www.threads.com/t/${encodeURIComponent(parentCode)}`
      : undefined;

    const postExcerpt =
      stripWeiboHtml(
        String(
          args.parent_text ??
            args.context_text ??
            args.extra?.parent_text ??
            item.parent_post?.text ??
            '',
        ),
      ).slice(0, 140) || (targetId ? `Threads 原帖 #${targetId}` : '（Threads 原帖）');

    localSeen.add(id);
    parsed.push({
      id,
      platform: 'threads',
      authorName,
      authorUid,
      authorVerified: Boolean(item.user?.is_verified),
      text,
      postExcerpt,
      postUrl,
      commentUrl,
      targetId: targetId || undefined,
      createdAt: Number.isFinite(createdMs)
        ? new Date(createdMs).toISOString()
        : new Date(nowMs).toISOString(),
      sourceLabel: 'Threads Replies',
      status: 'pending',
    });
  }

  return parsed.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAuditCsv(items: WeiboCommentItem[]): string {
  const headers = [
    '平台',
    '评论ID',
    '评论者',
    'UID',
    '评论内容',
    '不友善概率',
    '判定类型',
    '敌意评分(0-3)',
    '处理结果',
    '时间',
  ];
  const rows = items.map((item) => [
    PLATFORM_META[item.platform ?? 'weibo'].label,
    item.id,
    item.authorName,
    item.authorUid,
    item.text,
    item.decision ? `${(item.decision.isUnfriendlyProb * 100).toFixed(1)}%` : '-',
    item.decision ? item.decision.category : '-',
    item.decision ? item.decision.hostilityScore.toFixed(2) : '-',
    item.status,
    item.createdAt,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function isMaliciousOffenseStatus(
  status: ActionStatus,
): status is Extract<ActionStatus, 'deleted' | 'hidden' | 'collapsed' | 'dry_run_flagged'> {
  return (
    status === 'deleted' ||
    status === 'hidden' ||
    status === 'collapsed' ||
    status === 'dry_run_flagged'
  );
}

/**
 * Derive the Potential Troll List from historical comment records:
 * - Aggregates distinct malicious comments (deleted / hidden / collapsed / dry_run_flagged) per (platform, author ID).
 * - Automatically includes any author with strictly more than `minExclusive` (> 3, i.e. 4+) hits.
 * - Strictly excludes owner accounts (autoWhitelistSelf) and manual whitelist entries.
 */
export function buildPotentialTrollList(
  records: WeiboCommentItem[],
  policy: Pick<GuardPolicyConfig, 'autoWhitelistSelf' | 'selfAccounts' | 'whitelistUsers'>,
  minExclusive: number = POTENTIAL_TROLL_MIN_EXCLUSIVE,
): PotentialTrollEntry[] {
  const seenCommentKeys = new Set<string>();
  const buckets = new Map<
    string,
    {
      key: string;
      platform: PlatformId;
      authorName: string;
      authorUid: string;
      deletedCount: number;
      hiddenCount: number;
      collapsedCount: number;
      flaggedCount: number;
      probSum: number;
      probCount: number;
      lastOffenseAt: string;
      samples: PotentialTrollEntry['recentSamples'];
    }
  >();

  const whitelistSet = buildNormalizedWhitelistSet(policy.whitelistUsers);

  for (const item of records) {
    if (!isMaliciousOffenseStatus(item.status)) continue;
    const platform: PlatformId = isValidPlatformId(item.platform) ? item.platform : 'weibo';

    // 排除博主本人与白名单用户
    if (
      isSelfAccountComment({ authorName: item.authorName, authorUid: item.authorUid, platform }, policy) ||
      isUserWhitelisted({ authorName: item.authorName, authorUid: item.authorUid }, whitelistSet)
    ) {
      continue;
    }

    const commentDedupKey = `${platform}:${item.id}`;
    if (seenCommentKeys.has(commentDedupKey)) continue;
    seenCommentKeys.add(commentDedupKey);

    const normalizedUid = item.authorUid.trim().toLowerCase();
    const normalizedName = item.authorName.trim().replace(/^@/, '').toLowerCase();
    const identity = normalizedUid || normalizedName;
    if (!identity) continue;

    const authorKey = `${platform}:${identity}`;
    const eventTime = item.decision?.evaluatedAt || item.createdAt;
    let bucket = buckets.get(authorKey);
    if (!bucket) {
      bucket = {
        key: authorKey,
        platform,
        authorName: item.authorName.trim() || identity,
        authorUid: item.authorUid.trim(),
        deletedCount: 0,
        hiddenCount: 0,
        collapsedCount: 0,
        flaggedCount: 0,
        probSum: 0,
        probCount: 0,
        lastOffenseAt: eventTime,
        samples: [],
      };
      buckets.set(authorKey, bucket);
    }

    if (item.status === 'deleted') bucket.deletedCount += 1;
    else if (item.status === 'hidden') bucket.hiddenCount += 1;
    else if (item.status === 'collapsed') bucket.collapsedCount += 1;
    else if (item.status === 'dry_run_flagged') bucket.flaggedCount += 1;

    if (typeof item.decision?.isUnfriendlyProb === 'number') {
      bucket.probSum += item.decision.isUnfriendlyProb;
      bucket.probCount += 1;
    }

    if (Date.parse(eventTime) > Date.parse(bucket.lastOffenseAt)) {
      bucket.lastOffenseAt = eventTime;
      if (item.authorName.trim()) bucket.authorName = item.authorName.trim();
    }

    bucket.samples.push({
      id: item.id,
      text: item.text,
      status: item.status,
      time: eventTime,
      unfriendlyProb:
        typeof item.decision?.isUnfriendlyProb === 'number'
          ? item.decision.isUnfriendlyProb
          : null,
    });
  }

  const result: PotentialTrollEntry[] = [];
  for (const bucket of buckets.values()) {
    const hitCount =
      bucket.deletedCount + bucket.hiddenCount + bucket.collapsedCount + bucket.flaggedCount;
    if (hitCount <= minExclusive) continue;

    bucket.samples.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    result.push({
      key: bucket.key,
      platform: bucket.platform,
      authorName: bucket.authorName,
      authorUid: bucket.authorUid,
      hitCount,
      deletedCount: bucket.deletedCount,
      hiddenCount: bucket.hiddenCount,
      collapsedCount: bucket.collapsedCount,
      flaggedCount: bucket.flaggedCount,
      avgUnfriendlyProb: bucket.probCount > 0 ? bucket.probSum / bucket.probCount : null,
      lastOffenseAt: bucket.lastOffenseAt,
      recentSamples: bucket.samples.slice(0, 5),
    });
  }

  return result.sort((a, b) => {
    if (b.hitCount !== a.hitCount) return b.hitCount - a.hitCount;
    return Date.parse(b.lastOffenseAt) - Date.parse(a.lastOffenseAt);
  });
}

export function buildPotentialTrollsCsv(entries: PotentialTrollEntry[]): string {
  const headers = [
    '平台',
    '用户昵称/Handle',
    'UID',
    '累计恶意次数',
    '微博删除次数',
    'X/Threads隐藏次数',
    '即刻折叠免打扰次数',
    '标记次数',
    '平均不友善概率',
    '最近一次时间',
    '最近一条恶意评论',
  ];
  const rows = entries.map((e) => [
    PLATFORM_META[e.platform].label,
    e.authorName,
    e.authorUid || '-',
    e.hitCount,
    e.deletedCount,
    e.hiddenCount,
    e.collapsedCount,
    e.flaggedCount,
    e.avgUnfriendlyProb !== null ? `${(e.avgUnfriendlyProb * 100).toFixed(1)}%` : '-',
    e.lastOffenseAt,
    e.recentSamples[0]?.text ?? '',
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function isValidUnfriendlyCategory(val: string): val is UnfriendlyCategory {
  return [
    'friendly',
    'nitpicking',
    'rhetorical_attack',
    'provocation',
    'insult_abuse',
    'sarcasm_mockery',
    'other',
  ].includes(val);
}

/**
 * Deterministic initial multi-platform received-comments stream (微博 + X + 即刻 + Threads)
 * for live testing with Gemini Decision.
 */
export function createSeedWeiboComments(): WeiboCommentItem[] {
  const now = Date.now();
  return [
    {
      id: '510948271001',
      platform: 'weibo',
      authorName: '懂王观察局',
      authorUid: '7391820411',
      text: '就这水平也好意思发长文科普？连基础概念都没搞明白就在这误人子弟，笑死人了。',
      postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
      postUrl: 'https://weibo.com/detail/510948270001',
      createdAt: new Date(now - 2 * 60 * 1000).toISOString(),
      sourceLabel: 'iPhone客户端',
      status: 'pending',
    },
    {
      id: '189042188901234001',
      platform: 'x',
      authorName: 'snarky_dev_99',
      authorUid: '189001122',
      text: 'Imagine writing a whole thread about web perf when your own site lags like 2005. Did you even benchmark this or just farm engagement?',
      postExcerpt: 'Just published our 2026 frontend performance checklist for React SPAs.',
      postUrl: 'https://x.com/i/web/status/189042188901230000',
      commentUrl: 'https://x.com/snarky_dev_99/status/189042188901234001',
      createdAt: new Date(now - 4 * 60 * 1000).toISOString(),
      sourceLabel: 'X Replies',
      status: 'pending',
    },
    {
      id: 'jk_67a91c0021',
      platform: 'jike',
      authorName: '匿名杠精即友',
      authorUid: 'jk_u_88210',
      text: '真服了，这种小学生都知道的常识还当干货发圈子？为了蹭精选脸都不要了吧。',
      postExcerpt: '独立开发三个月复盘：从 0 到前 100 位付费用户踩过的 4 个坑。',
      postUrl: 'https://web.okjike.com/originalPost/67a91b00f12c340012a8b901',
      targetId: '67a91b00f12c340012a8b901',
      targetType: 'ORIGINAL_POST',
      createdAt: new Date(now - 7 * 60 * 1000).toISOString(),
      sourceLabel: '即刻网页版',
      status: 'pending',
    },
    {
      id: 'th_3498120041',
      platform: 'threads',
      authorName: 'cynical_threader',
      authorUid: '5400192831',
      text: '是谁给你的勇气把这种半吊子体验拿出来教人？纯属浪费大家时间，赶紧删了吧。',
      postExcerpt: '最近用新工具重写了个人博客的评论同步流，延迟降了一半。',
      postUrl: 'https://www.threads.com/@threads_self/post/C9demoParent01',
      commentUrl: 'https://www.threads.com/@cynical_threader/post/C9demoReply01',
      targetId: '3498120000',
      createdAt: new Date(now - 9 * 60 * 1000).toISOString(),
      sourceLabel: 'Threads Replies',
      status: 'pending',
    },
    {
      id: '510948271002',
      platform: 'weibo',
      authorName: '林间慢跑的猫',
      authorUid: '5820193342',
      text: '写得太清晰了！正好这两天遇到首屏白屏问题，收藏了慢慢照着排查，谢谢博主分享。',
      postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
      postUrl: 'https://weibo.com/detail/510948270001',
      createdAt: new Date(now - 11 * 60 * 1000).toISOString(),
      sourceLabel: 'HarmonyOS设备',
      status: 'pending',
    },
    {
      id: '189042188901234002',
      platform: 'x',
      authorName: 'alex_dev',
      authorUid: '189003344',
      text: 'Haha bold claim on bundle size, let us grab coffee next week and compare traces!',
      postExcerpt: 'Just published our 2026 frontend performance checklist for React SPAs.',
      postUrl: 'https://x.com/i/web/status/189042188901230000',
      commentUrl: 'https://x.com/alex_dev/status/189042188901234002',
      createdAt: new Date(now - 15 * 60 * 1000).toISOString(),
      sourceLabel: 'X Replies',
      status: 'pending',
    },
    {
      id: 'jk_67a91c0022',
      platform: 'jike',
      authorName: '早起写代码',
      authorUid: 'jk_u_44192',
      text: '第三点关于冷启动定价的复盘很有共鸣，祝产品越来越好！',
      postExcerpt: '独立开发三个月复盘：从 0 到前 100 位付费用户踩过的 4 个坑。',
      postUrl: 'https://web.okjike.com/originalPost/67a91b00f12c340012a8b901',
      targetId: '67a91b00f12c340012a8b901',
      targetType: 'ORIGINAL_POST',
      createdAt: new Date(now - 20 * 60 * 1000).toISOString(),
      sourceLabel: '即刻网页版',
      status: 'pending',
    },
    {
      id: 'th_3498120042',
      platform: 'threads',
      authorName: 'design_mira',
      authorUid: '5400991244',
      text: 'Love how clean this setup is! Did you keep the webhook sync on the edge or purely client-side?',
      postExcerpt: '最近用新工具重写了个人博客的评论同步流，延迟降了一半。',
      postUrl: 'https://www.threads.com/@threads_self/post/C9demoParent01',
      commentUrl: 'https://www.threads.com/@design_mira/post/C9demoReply02',
      targetId: '3498120000',
      createdAt: new Date(now - 23 * 60 * 1000).toISOString(),
      sourceLabel: 'Threads Replies',
      status: 'pending',
    },
    // 历史已判定恶意记录（同一 ID 累计 4 次 > 3 次，演示自动收录至“潜在喷子列表”）
    {
      id: '510948270901',
      platform: 'weibo',
      authorName: '杠精老熟人',
      authorUid: '8820194401',
      text: '又来卖弄你那点三脚猫功夫了？真替你的粉丝感到悲哀。',
      postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
      postUrl: 'https://weibo.com/detail/510948270001',
      createdAt: new Date(now - 2 * 3600 * 1000).toISOString(),
      sourceLabel: 'iPhone客户端',
      status: 'deleted',
      decision: {
        isUnfriendlyProb: 0.94,
        noulConfidence: 0.94,
        category: 'sarcasm_mockery',
        categoryConfidence: 0.88,
        categoryProbabilities: { sarcasm_mockery: 0.88, provocation: 0.09, friendly: 0.03 },
        hostilityScore: 2.35,
        hostilityConfidence: 0.9,
        hostilityLegend: {},
        hostilityProbabilities: { '0': 0.01, '1': 0.08, '2': 0.46, '3': 0.45 },
        model: 'gemini-decision-2',
        latencyMs: 410,
        outputTokens: 0,
        evaluatedAt: new Date(now - 2 * 3600 * 1000).toISOString(),
      },
    },
    {
      id: '510948270902',
      platform: 'weibo',
      authorName: '杠精老熟人',
      authorUid: '8820194401',
      text: '不会吧不会吧，这都要拿出来吹？收了多少恰饭钱啊？',
      postExcerpt: '昨晚体验了新款降噪耳机，简单录了一段地铁通勤实测对比。',
      postUrl: 'https://weibo.com/detail/510948269201',
      createdAt: new Date(now - 5 * 3600 * 1000).toISOString(),
      sourceLabel: 'iPhone客户端',
      status: 'deleted',
      decision: {
        isUnfriendlyProb: 0.91,
        noulConfidence: 0.91,
        category: 'rhetorical_attack',
        categoryConfidence: 0.85,
        categoryProbabilities: { rhetorical_attack: 0.85, sarcasm_mockery: 0.12, friendly: 0.03 },
        hostilityScore: 2.1,
        hostilityConfidence: 0.86,
        hostilityLegend: {},
        hostilityProbabilities: { '0': 0.02, '1': 0.12, '2': 0.6, '3': 0.26 },
        model: 'gemini-decision-2',
        latencyMs: 390,
        outputTokens: 0,
        evaluatedAt: new Date(now - 5 * 3600 * 1000).toISOString(),
      },
    },
    {
      id: '510948270903',
      platform: 'weibo',
      authorName: '杠精老熟人',
      authorUid: '8820194401',
      text: '拍成这鬼样子也好意思叫街拍？连对焦都没对准，笑死。',
      postExcerpt: '周末去江南古镇拍了一组阴雨天的胶片感街拍，分享几张喜欢的。',
      postUrl: 'https://weibo.com/detail/510948268104',
      createdAt: new Date(now - 10 * 3600 * 1000).toISOString(),
      sourceLabel: 'iPhone客户端',
      status: 'dry_run_flagged',
      decision: {
        isUnfriendlyProb: 0.89,
        noulConfidence: 0.89,
        category: 'nitpicking',
        categoryConfidence: 0.81,
        categoryProbabilities: { nitpicking: 0.81, sarcasm_mockery: 0.16, friendly: 0.03 },
        hostilityScore: 2.05,
        hostilityConfidence: 0.84,
        hostilityLegend: {},
        hostilityProbabilities: { '0': 0.02, '1': 0.15, '2': 0.59, '3': 0.24 },
        model: 'gemini-decision-2',
        latencyMs: 420,
        outputTokens: 0,
        evaluatedAt: new Date(now - 10 * 3600 * 1000).toISOString(),
      },
    },
    {
      id: '510948270904',
      platform: 'weibo',
      authorName: '杠精老熟人',
      authorUid: '8820194401',
      text: '纯纯误人子弟的垃圾文章，建议趁早退网别出来丢人现眼。',
      postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
      postUrl: 'https://weibo.com/detail/510948270001',
      createdAt: new Date(now - 18 * 3600 * 1000).toISOString(),
      sourceLabel: 'iPhone客户端',
      status: 'deleted',
      decision: {
        isUnfriendlyProb: 0.97,
        noulConfidence: 0.97,
        category: 'insult_abuse',
        categoryConfidence: 0.92,
        categoryProbabilities: { insult_abuse: 0.92, provocation: 0.07, friendly: 0.01 },
        hostilityScore: 2.75,
        hostilityConfidence: 0.95,
        hostilityLegend: {},
        hostilityProbabilities: { '0': 0.0, '1': 0.02, '2': 0.21, '3': 0.77 },
        model: 'gemini-decision-2',
        latencyMs: 380,
        outputTokens: 0,
        evaluatedAt: new Date(now - 18 * 3600 * 1000).toISOString(),
      },
    },
  ];
}
