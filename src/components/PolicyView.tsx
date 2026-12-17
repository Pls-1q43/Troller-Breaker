import { useState, type FormEvent } from 'react';
import { Download, ExternalLink, Plus, RotateCcw, X } from 'lucide-react';
import {
  CATEGORY_META,
  PLATFORM_META,
  PLATFORM_ORDER,
  type DecisionProviderId,
  type ExtensionLanguage,
  type GuardPolicyConfig,
  type PlatformId,
  type PlatformMode,
  type UnfriendlyCategory,
  type WeiboCommentItem,
} from '../lib/types';
import {
  DECISION_PROVIDER_META,
  DEFAULT_DECISION_PROVIDERS,
  buildConsoleDiagnosticReport,
  resolveProviderEndpoint,
} from '../lib/policy';

interface PolicyViewProps {
  policy: GuardPolicyConfig;
  comments: WeiboCommentItem[];
  onUpdatePolicy: (patch: Partial<GuardPolicyConfig>) => void;
  onResetPolicy: () => void;
}

const HOSTILE_CATEGORIES: Exclude<UnfriendlyCategory, 'friendly' | 'other'>[] = [
  'nitpicking',
  'rhetorical_attack',
  'provocation',
  'insult_abuse',
  'sarcasm_mockery',
];

const PROVIDER_ORDER: DecisionProviderId[] = ['gemini', 'openai', 'jev'];

export function PolicyView({ policy, comments, onUpdatePolicy, onResetPolicy }: PolicyViewProps) {
  const [newWhitelist, setNewWhitelist] = useState('');
  const [whitelistError, setWhitelistError] = useState<string | null>(null);
  const [debugExportMsg, setDebugExportMsg] = useState<string | null>(null);

  function handleExportDiagnostics() {
    const report = buildConsoleDiagnosticReport(policy, comments);
    const json = JSON.stringify(report, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `troller-breaker-console-debug-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setDebugExportMsg('已导出脱敏诊断日志 (.json)');
    setTimeout(() => setDebugExportMsg(null), 3000);
  }

  const activeProvider = policy.decisionProvider.activeProvider;
  const activeProviderCfg = policy.decisionProvider.providers[activeProvider];
  const resolvedEndpoint = resolveProviderEndpoint(activeProvider, activeProviderCfg.baseUrl);

  function selectProvider(id: DecisionProviderId) {
    onUpdatePolicy({
      decisionProvider: {
        ...policy.decisionProvider,
        activeProvider: id,
      },
    });
  }

  function updateActiveProviderField(patch: { model?: string; baseUrl?: string }) {
    onUpdatePolicy({
      decisionProvider: {
        ...policy.decisionProvider,
        providers: {
          ...policy.decisionProvider.providers,
          [activeProvider]: {
            ...activeProviderCfg,
            ...patch,
          },
        },
      },
    });
  }

  function resetActiveProviderDefaults() {
    const def = DEFAULT_DECISION_PROVIDERS.providers[activeProvider];
    updateActiveProviderField({ model: def.model, baseUrl: def.baseUrl });
  }

  function updatePlatform(id: PlatformId, patch: { enabled?: boolean; mode?: PlatformMode }) {
    onUpdatePolicy({
      platforms: {
        ...policy.platforms,
        [id]: {
          ...policy.platforms[id],
          ...patch,
        },
      },
    });
  }

  function toggleCategory(cat: Exclude<UnfriendlyCategory, 'friendly' | 'other'>) {
    const exists = policy.targetCategories.includes(cat);
    const next = exists
      ? policy.targetCategories.filter((item) => item !== cat)
      : [...policy.targetCategories, cat];
    onUpdatePolicy({ targetCategories: next });
  }

  function handleAddWhitelist(e: FormEvent) {
    e.preventDefault();
    const cleaned = newWhitelist.trim().replace(/^@/, '');
    if (!cleaned) {
      setWhitelistError('请输入要加入白名单的微博昵称、X / Threads Handle 或即刻用户名。');
      return;
    }
    if (policy.whitelistUsers.includes(cleaned)) {
      setWhitelistError('该账号已在白名单列表中。');
      return;
    }
    setWhitelistError(null);
    onUpdatePolicy({ whitelistUsers: [...policy.whitelistUsers, cleaned] });
    setNewWhitelist('');
  }

  function removeWhitelist(target: string) {
    onUpdatePolicy({
      whitelistUsers: policy.whitelistUsers.filter((u) => u !== target),
    });
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Decision Model Provider & Extension Language (Exported to Extension Defaults) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI 模型与插件语言
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              支持 Gemini Decision（默认优先 Decision 2，限额满后自动降级至 Decision 1）、OpenAI Decisions API 和 Jev。默认已填官方地址，用中转站或本地代理可直接修改 Base URL；API Key 仅保存在你本地插件中。
            </p>
          </div>
          <div className="shrink-0">
            <label htmlFor="ext-language-select" className="sr-only">
              插件默认界面语言
            </label>
            <select
              id="ext-language-select"
              value={policy.language}
              onChange={(e) => onUpdatePolicy({ language: e.target.value as ExtensionLanguage })}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              <option value="auto">插件语言：跟随浏览器（自动）</option>
              <option value="zh">插件语言：简体中文</option>
              <option value="en">Extension Language: English</option>
            </select>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3" role="radiogroup" aria-label="选择决策模型服务商">
            {PROVIDER_ORDER.map((pid) => {
              const meta = DECISION_PROVIDER_META[pid];
              const isSelected = activeProvider === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => selectProvider(pid)}
                  className={`text-left p-3.5 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">{meta.label}</div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
                    {policy.decisionProvider.providers[pid].model}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400 truncate">
                    {meta.defaultBaseUrl}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label htmlFor="provider-model-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                模型名称（Model）
              </label>
              <input
                id="provider-model-input"
                type="text"
                value={activeProviderCfg.model}
                onChange={(e) => updateActiveProviderField({ model: e.target.value })}
                placeholder={DEFAULT_DECISION_PROVIDERS.providers[activeProvider].model}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div className="md:col-span-8">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="provider-baseurl-input" className="text-xs font-medium text-slate-700">
                  Base URL（支持中转站或本地代理）
                </label>
                <button
                  type="button"
                  onClick={resetActiveProviderDefaults}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  恢复官方默认
                </button>
              </div>
              <input
                id="provider-baseurl-input"
                type="text"
                value={activeProviderCfg.baseUrl}
                onChange={(e) => updateActiveProviderField({ baseUrl: e.target.value })}
                placeholder={DEFAULT_DECISION_PROVIDERS.providers[activeProvider].baseUrl}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <p className="mt-1.5 text-xs text-slate-500 font-mono truncate" data-testid="resolved-provider-endpoint">
                实际请求地址：{resolvedEndpoint}
              </p>
            </div>
          </div>

          {activeProvider === 'gemini' && (
            <p className="text-xs text-slate-500 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              自动降级策略：默认优先调用 <span className="font-mono text-slate-700">gemini-decision-2</span>，限额满后自动降级至 <span className="font-mono text-slate-700">gemini-decision-1</span>。目前 Google 免费层级为 Decision 2 和 Decision 1 每个 Key 每日提供 1 万次调用额度，单 Key 可满足每日 2 万条评论检查。
            </p>
          )}
        </div>
      </section>

      {/* Independent Per-Platform Enable & Mode Controls */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            平台执行模式
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            可分别开关各平台，并选择“清理模式”（自动处理）或“标记模式”（仅在队列中标记，等你确认后再处理）。
          </p>
        </div>

        <div className="divide-y divide-slate-200" data-testid="platform-controls">
          {PLATFORM_ORDER.map((id) => {
            const meta = PLATFORM_META[id];
            const cfg = policy.platforms[id];
            return (
              <div
                key={id}
                className="p-5 sm:px-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    id={`platform-enable-${id}`}
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => updatePlatform(id, { enabled: e.target.checked })}
                    className="mt-1 w-4 h-4 accent-[#D93829] rounded shrink-0"
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor={`platform-enable-${id}`}
                      className="text-sm font-semibold text-slate-900 cursor-pointer flex items-center gap-2"
                    >
                      <span>{meta.label}</span>
                      <span className="font-mono text-xs font-normal text-slate-400">
                        {meta.domain}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          cfg.enabled ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {cfg.enabled ? '已开启' : '已关闭'}
                      </span>
                    </label>
                    <p className="mt-0.5 text-xs text-slate-500">{meta.description}</p>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label={`${meta.label}执行模式`}
                  className={`inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0 ${
                    !cfg.enabled ? 'opacity-50' : ''
                  }`}
                >
                  <button
                    type="button"
                    disabled={!cfg.enabled}
                    onClick={() => updatePlatform(id, { mode: 'auto' })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      cfg.mode === 'auto'
                        ? 'bg-white text-[#D93829] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    清理模式
                  </button>
                  <button
                    type="button"
                    disabled={!cfg.enabled}
                    onClick={() => updatePlatform(id, { mode: 'spare' })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      cfg.mode === 'spare'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    标记模式
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Shared Policy Thresholds */}
      <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        <div className="p-6">
          <h2 className="text-base font-semibold text-slate-900">判定标准与检查频率</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            同时满足不友善概率和最低敌意分时才会触发处理，所有已开启平台共用同一套标准。
          </p>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="threshold-slider" className="text-sm font-medium text-slate-900">
                不友善触发阈值
              </label>
              <span className="text-sm font-mono font-semibold text-[#D93829] tabular-nums">
                {(policy.unfriendlyThreshold * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="threshold-slider"
              type="range"
              min={0.5}
              max={0.95}
              step={0.01}
              value={policy.unfriendlyThreshold}
              onChange={(e) =>
                onUpdatePolicy({ unfriendlyThreshold: Number(e.target.value) })
              }
              className="w-full accent-[#D93829]"
            />
            <div className="mt-1.5 flex justify-between text-xs text-slate-500">
              <span>50%（更严格）</span>
              <span>72%（推荐）</span>
              <span>95%（少误伤）</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="hostility-slider" className="text-sm font-medium text-slate-900">
                最低敌意分（0–3 分）
              </label>
              <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                {policy.minHostilityScore.toFixed(2)} / 3.00
              </span>
            </div>
            <input
              id="hostility-slider"
              type="range"
              min={0.5}
              max={2.5}
              step={0.05}
              value={policy.minHostilityScore}
              onChange={(e) =>
                onUpdatePolicy({ minHostilityScore: Number(e.target.value) })
              }
              className="w-full accent-slate-900"
            />
            <div className="mt-1.5 flex justify-between text-xs text-slate-500">
              <span>0.50（含轻微挑刺）</span>
              <span>1.25（中度以上）</span>
              <span>2.50（仅重度辱骂）</span>
            </div>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="poll-interval" className="block text-sm font-medium text-slate-900 mb-1.5">
              自动检查频率
            </label>
            <select
              id="poll-interval"
              value={policy.pollIntervalMinutes}
              onChange={(e) =>
                onUpdatePolicy({ pollIntervalMinutes: Number(e.target.value) })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              <option value={1}>每 1 分钟</option>
              <option value={5}>每 5 分钟（推荐）</option>
              <option value={10}>每 10 分钟</option>
              <option value={15}>每 15 分钟</option>
            </select>
          </div>

          <div>
            <label htmlFor="recent-window" className="block text-sm font-medium text-slate-900 mb-1.5">
              只看多久内的评论
            </label>
            <select
              id="recent-window"
              value={policy.recentWindowHours}
              onChange={(e) =>
                onUpdatePolicy({ recentWindowHours: Number(e.target.value) })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              <option value={6}>最近 6 小时</option>
              <option value={24}>最近 24 小时（推荐）</option>
              <option value={48}>最近 48 小时</option>
              <option value={72}>最近 72 小时</option>
            </select>
          </div>
        </div>

        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <label htmlFor="notify-toggle" className="flex items-center gap-3 text-sm text-slate-700 cursor-pointer">
            <input
              id="notify-toggle"
              type="checkbox"
              checked={policy.notifyOnDelete}
              onChange={(e) => onUpdatePolicy({ notifyOnDelete: e.target.checked })}
              className="w-4 h-4 accent-[#D93829] rounded"
            />
            自动处理评论后发送浏览器通知
          </label>
          <button
            type="button"
            onClick={onResetPolicy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            恢复默认设置
          </button>
        </div>
      </section>

      {/* Target Unfriendly Categories */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">不友善行为维度</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          勾选你想拦截的评论类型，命中且超过上方阈值时才会处理。
        </p>

        <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
          {HOSTILE_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const checked = policy.targetCategories.includes(cat);
            return (
              <label
                key={cat}
                className="flex items-start gap-3 py-3.5 cursor-pointer hover:bg-slate-50/60 px-2 -mx-2 rounded-lg"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleCategory(cat)}
                  className="mt-0.5 w-4 h-4 accent-[#D93829] rounded"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900">{meta.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{meta.shortDesc}</div>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Cross-Platform Whitelist + Auto-Whitelist Self */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">白名单（跳过检测）</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            白名单里的账号发评论不会触发检测和处理，省额度也不会误伤熟人。
          </p>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
          <label htmlFor="auto-whitelist-self" className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
            <input
              id="auto-whitelist-self"
              type="checkbox"
              checked={policy.autoWhitelistSelf !== false}
              onChange={(e) => onUpdatePolicy({ autoWhitelistSelf: e.target.checked })}
              className="w-4 h-4 accent-[#D93829] rounded"
            />
            自动跳过我自己的账号
          </label>
          <p className="pl-6 text-xs text-slate-500">
            插件会自动识别当前登录的微博、X、即刻与 Threads 本人账号，自己回复评论不会被检测或误处理。
          </p>
        </div>

        <form onSubmit={handleAddWhitelist} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="新增白名单昵称、Handle 或 UID"
            value={newWhitelist}
            onChange={(e) => {
              setNewWhitelist(e.target.value);
              if (whitelistError) setWhitelistError(null);
            }}
            placeholder="输入微博昵称、X / Threads Handle（不带 @）或即刻用户名"
            className="flex-1 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            加入白名单
          </button>
        </form>
        {whitelistError && (
          <p role="alert" className="text-xs font-medium text-[#D93829]">
            {whitelistError}
          </p>
        )}

        <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="whitelist-items">
          {policy.whitelistUsers.length === 0 ? (
            <li className="py-4 text-xs text-slate-500">暂未添加手动白名单账号。</li>
          ) : (
            policy.whitelistUsers.map((user) => (
              <li key={user} className="py-3 flex items-center justify-between text-sm">
                <span className="text-slate-800 font-medium">{user}</span>
                <button
                  type="button"
                  onClick={() => removeWhitelist(user)}
                  aria-label={`从白名单移除 ${user}`}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#D93829] px-2 py-1 rounded"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  移除
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      {/* Debug Mode & Diagnostics */}
      <section
        data-testid="settings-debug-card"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">调试模式与诊断日志</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            开启后，导出的 Chrome 插件将默认启用调试模式并记录后台生命周期、弹窗加载耗时、网络请求和异常明细（最多保留最近 500 条）；导出文件已自动脱敏，不包含任何 API Key 或 Cookie。
          </p>
        </div>

        <label
          htmlFor="debug-mode-toggle"
          className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer"
        >
          <input
            id="debug-mode-toggle"
            data-testid="debug-mode-toggle"
            type="checkbox"
            checked={Boolean(policy.debugMode)}
            onChange={(e) => onUpdatePolicy({ debugMode: e.target.checked })}
            className="w-4 h-4 accent-[#D93829] rounded"
          />
          开启调试模式（在扩展设置中可随时开关并导出完整运行日志）
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            data-testid="export-diagnostics-btn"
            onClick={handleExportDiagnostics}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            导出诊断日志 (.json)
          </button>
          {debugExportMsg && (
            <span className="text-xs font-medium text-emerald-700">{debugExportMsg}</span>
          )}
        </div>
      </section>

      {/* About Author */}
      <section
        data-testid="settings-author-card"
        className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div>
          <h2 className="text-sm font-semibold text-slate-900">关于作者</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            喷子杀手由 @评论尸 设计与维护，欢迎通过博客或 X 交流反馈。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs shrink-0">
          <a
            href="https://1q43.blog"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#D93829] hover:underline underline-offset-2 whitespace-nowrap"
          >
            个人博客 (1q43.blog)
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <a
            href="https://x.com/JeffreyCalm"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#D93829] hover:underline underline-offset-2 whitespace-nowrap"
          >
            X (@JeffreyCalm)
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
