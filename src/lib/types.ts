export type PlatformId = 'weibo' | 'x' | 'jike' | 'threads';

export type PlatformMode = 'auto' | 'spare';

export type DecisionProviderId = 'gemini' | 'openai' | 'jev';

export type ExtensionLanguage = 'auto' | 'zh' | 'zh-TW' | 'en' | 'vi' | 'ja' | 'ko';

export interface DecisionProviderConfig {
  baseUrl: string;
  model: string;
  apiKey?: string; // Always empty in web/export defaults (strict BYOK in extension only)
}

export interface DecisionProviderSettings {
  activeProvider: DecisionProviderId;
  providers: Record<DecisionProviderId, DecisionProviderConfig>;
}

export interface PlatformConfig {
  enabled: boolean;
  mode: PlatformMode;
}

export type PlatformConfigMap = Record<PlatformId, PlatformConfig>;

export interface SelfAccountIdentity {
  uid?: string;
  name?: string;
}

export type SelfAccountsMap = Partial<Record<PlatformId, SelfAccountIdentity>>;

export type UnfriendlyCategory =
  | 'friendly'
  | 'nitpicking'
  | 'rhetorical_attack'
  | 'provocation'
  | 'insult_abuse'
  | 'sarcasm_mockery'
  | 'other';

export type ActionStatus =
  | 'pending'
  | 'scanning'
  | 'deleted'
  | 'hidden'
  | 'collapsed'
  | 'dry_run_flagged'
  | 'kept'
  | 'whitelisted'
  | 'restored'
  | 'error';

export type EnforcementAction =
  | 'delete'
  | 'hide_reply'
  | 'collapse_and_mute'
  | 'hide_for_everyone'
  | 'none';

export interface DecisionBreakdown {
  isUnfriendlyProb: number; // noul P(unfriendly) in [0.01, 0.99]
  noulConfidence: number;
  category: UnfriendlyCategory;
  categoryConfidence: number;
  categoryProbabilities: Record<string, number>;
  hostilityScore: number; // expected rubric index in [0, 3]
  hostilityConfidence: number;
  hostilityLegend: Record<string, string>;
  hostilityProbabilities: Record<string, number>;
  model: string;
  latencyMs: number;
  outputTokens: number;
  evaluatedAt: string;
}

export interface WeiboCommentItem {
  id: string;
  platform: PlatformId;
  authorName: string;
  authorUid: string;
  authorVerified?: boolean;
  text: string;
  postExcerpt: string;
  postUrl?: string; // Direct permalink to the original post (Weibo / X / Jike / Threads)
  commentUrl?: string; // Direct permalink to the specific comment/reply when supported (e.g. X / Threads)
  targetType?: string; // e.g. Jike ORIGINAL_POST / REPOST
  notificationId?: string; // e.g. Jike notification ID for mute / stop notifications
  targetId?: string; // e.g. Jike parent post ID or Threads containing thread ID
  createdAt: string;
  sourceLabel: string;
  status: ActionStatus;
  decision?: DecisionBreakdown;
  errorMessage?: string;
}

export interface GuardPolicyConfig {
  enabled: boolean;
  dryRun: boolean; // legacy fallback, synchronized with platforms
  platforms: PlatformConfigMap;
  language: ExtensionLanguage;
  decisionProvider: DecisionProviderSettings;
  unfriendlyThreshold: number; // 0.50 - 0.95 (strictly inside 0.01..0.99)
  minHostilityScore: number; // 0.5 - 2.5 on 0..3 rubric
  pollIntervalMinutes: number; // 1 - 15
  recentWindowHours: number; // 1 - 72
  notifyOnDelete: boolean;
  autoWhitelistSelf: boolean;
  debugMode?: boolean;
  selfAccounts?: SelfAccountsMap;
  targetCategories: Exclude<UnfriendlyCategory, 'friendly' | 'other'>[];
  whitelistUsers: string[]; // nicknames, handles, or UIDs
}

export interface PolicyEvaluationResult {
  shouldDelete: boolean;
  shouldHide: boolean;
  shouldCollapseAndMute: boolean;
  enforcementAction: EnforcementAction;
  actionStatus: Extract<
    ActionStatus,
    'deleted' | 'hidden' | 'collapsed' | 'dry_run_flagged' | 'kept' | 'whitelisted'
  >;
  reason: string;
}

export interface PotentialTrollSample {
  id: string;
  text: string;
  status: Extract<ActionStatus, 'deleted' | 'hidden' | 'collapsed' | 'dry_run_flagged'>;
  time: string;
  unfriendlyProb: number | null;
}

export interface PotentialTrollEntry {
  key: string;
  platform: PlatformId;
  authorName: string;
  authorUid: string;
  hitCount: number;
  deletedCount: number;
  hiddenCount: number;
  collapsedCount: number;
  flaggedCount: number;
  avgUnfriendlyProb: number | null;
  lastOffenseAt: string;
  recentSamples: PotentialTrollSample[];
}

export interface ExtensionFileEntry {
  path: string;
  language: 'json' | 'javascript' | 'html' | 'css' | 'markdown';
  description: string;
  content: string;
}

export const PLATFORM_ORDER: PlatformId[] = ['weibo', 'x', 'jike', 'threads'];

export const PLATFORM_META: Record<
  PlatformId,
  {
    id: PlatformId;
    label: string;
    shortLabel: string;
    domain: string;
    autoActionLabel: string;
    doneStatusLabel: string;
    rowActionLabel: string;
    modeAutoLabel: string;
    description: string;
  }
> = {
  weibo: {
    id: 'weibo',
    label: '微博',
    shortLabel: '微博',
    domain: 'weibo.com',
    autoActionLabel: '清理模式',
    doneStatusLabel: '已删除',
    rowActionLabel: '删除',
    modeAutoLabel: '清理模式（自动删评）',
    description: '收到不友善评论时自动删除',
  },
  x: {
    id: 'x',
    label: 'X',
    shortLabel: 'X',
    domain: 'x.com',
    autoActionLabel: '清理模式',
    doneStatusLabel: '已隐藏回复',
    rowActionLabel: '隐藏回复',
    modeAutoLabel: '清理模式（隐藏回复）',
    description: '平台不支持删他人回复，自动执行隐藏回复 (Hide reply)',
  },
  jike: {
    id: 'jike',
    label: '即刻',
    shortLabel: '即刻',
    domain: 'web.okjike.com',
    autoActionLabel: '清理模式',
    doneStatusLabel: '已折叠 + 不再通知',
    rowActionLabel: '折叠 + 不再通知',
    modeAutoLabel: '清理模式（折叠+免打扰）',
    description: '平台不支持删评，自动折叠并设为不再通知',
  },
  threads: {
    id: 'threads',
    label: 'Threads',
    shortLabel: 'Threads',
    domain: 'threads.com',
    autoActionLabel: '清理模式',
    doneStatusLabel: '已对所有人隐藏',
    rowActionLabel: '对所有人隐藏',
    modeAutoLabel: '清理模式（对所有人隐藏）',
    description: '收到不友善回复时自动执行对所有人隐藏 (Hide for everyone)',
  },
};

export const CATEGORY_META: Record<
  UnfriendlyCategory,
  { label: string; shortDesc: string; isHostile: boolean }
> = {
  friendly: {
    label: '友善 / 正常交流',
    shortDesc: '鼓励、赞美、中立讨论或善意提问',
    isHostile: false,
  },
  nitpicking: {
    label: '吹毛求疵 / 挑刺',
    shortDesc: '刻意寻找微小瑕疵进行苛责或抬杠',
    isHostile: true,
  },
  rhetorical_attack: {
    label: '恶意反问 / 阴阳怪气',
    shortDesc: '使用诘问、质疑动机或“就这？”式反问',
    isHostile: true,
  },
  provocation: {
    label: '挑衅 / 引战',
    shortDesc: '故意激怒、带节奏、贴标签或拉踩引战',
    isHostile: true,
  },
  insult_abuse: {
    label: '辱骂 / 人身攻击',
    shortDesc: '脏话、贬损人格、外貌或智力羞辱',
    isHostile: true,
  },
  sarcasm_mockery: {
    label: '讽刺 / 嘲笑挖苦',
    shortDesc: '反话讥讽、冷嘲热讽、居高临下贬低',
    isHostile: true,
  },
  other: {
    label: '其他 / 广告无关',
    shortDesc: '纯表情、无意义水贴或广告',
    isHostile: false,
  },
};

export const HOSTILITY_RUBRIC: string[] = [
  '友善或中性：礼貌表达、赞美支持、正常分享或善意讨论，无攻击性。',
  '轻度不友善：轻微挑刺、吹毛求疵、略带不耐烦或轻度抬杠。',
  '中度不友善：明显的阴阳反问、讽刺挖苦、冷嘲热讽或刻意挑衅引战。',
  '重度不友善：直接辱骂、脏话诅咒、恶意人身攻击或极端羞辱。',
];
