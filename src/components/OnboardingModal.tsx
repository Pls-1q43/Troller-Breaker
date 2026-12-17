import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { DECISION_PROVIDER_META, DEFAULT_DECISION_PROVIDERS } from '../lib/policy';
import {
  PLATFORM_META,
  PLATFORM_ORDER,
  type DecisionProviderId,
  type GuardPolicyConfig,
  type PlatformId,
  type PlatformMode,
} from '../lib/types';

interface OnboardingModalProps {
  open: boolean;
  policy: GuardPolicyConfig;
  onClose: () => void;
  onComplete: (patch: Partial<GuardPolicyConfig>, skippedProvider: boolean) => void;
}

const PROVIDER_ORDER: DecisionProviderId[] = ['gemini', 'openai', 'jev'];

interface ProviderDraftMap {
  gemini: { model: string; baseUrl: string; apiKey: string };
  openai: { model: string; baseUrl: string; apiKey: string };
  jev: { model: string; baseUrl: string; apiKey: string };
}

export function OnboardingModal({
  open,
  policy,
  onClose,
  onComplete,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [platforms, setPlatforms] = useState(policy.platforms);
  const [activeProvider, setActiveProvider] = useState<DecisionProviderId>('gemini');
  const [providerDraft, setProviderDraft] = useState<ProviderDraftMap>(() => ({
    gemini: {
      model: policy.decisionProvider.providers.gemini.model || DEFAULT_DECISION_PROVIDERS.providers.gemini.model,
      baseUrl: policy.decisionProvider.providers.gemini.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.gemini.baseUrl,
      apiKey: '',
    },
    openai: {
      model: policy.decisionProvider.providers.openai.model || DEFAULT_DECISION_PROVIDERS.providers.openai.model,
      baseUrl: policy.decisionProvider.providers.openai.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.openai.baseUrl,
      apiKey: '',
    },
    jev: {
      model: policy.decisionProvider.providers.jev.model || DEFAULT_DECISION_PROVIDERS.providers.jev.model,
      baseUrl: policy.decisionProvider.providers.jev.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.jev.baseUrl,
      apiKey: '',
    },
  }));
  const [step3Error, setStep3Error] = useState('');
  const [completedSkipped, setCompletedSkipped] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setStep(1);
    setPlatforms({
      weibo: { ...policy.platforms.weibo },
      x: { ...policy.platforms.x },
      jike: { ...policy.platforms.jike },
      threads: { ...policy.platforms.threads },
    });
    // 默认推荐选中 Gemini Decision（优先 Decision 2，自动降级 Decision 1）
    setActiveProvider('gemini');
    setProviderDraft({
      gemini: {
        model: policy.decisionProvider.providers.gemini.model || DEFAULT_DECISION_PROVIDERS.providers.gemini.model,
        baseUrl: policy.decisionProvider.providers.gemini.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.gemini.baseUrl,
        apiKey: '',
      },
      openai: {
        model: policy.decisionProvider.providers.openai.model || DEFAULT_DECISION_PROVIDERS.providers.openai.model,
        baseUrl: policy.decisionProvider.providers.openai.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.openai.baseUrl,
        apiKey: '',
      },
      jev: {
        model: policy.decisionProvider.providers.jev.model || DEFAULT_DECISION_PROVIDERS.providers.jev.model,
        baseUrl: policy.decisionProvider.providers.jev.baseUrl || DEFAULT_DECISION_PROVIDERS.providers.jev.baseUrl,
        apiKey: '',
      },
    });
    setStep3Error('');
    setCompletedSkipped(false);
  }, [open, policy]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentProviderCfg = providerDraft[activeProvider];

  function updatePlatform(pid: PlatformId, patch: { enabled?: boolean; mode?: PlatformMode }) {
    setPlatforms((prev) => ({
      ...prev,
      [pid]: {
        ...prev[pid],
        ...patch,
      },
    }));
  }

  function updateProviderField(field: 'model' | 'baseUrl' | 'apiKey', value: string) {
    setProviderDraft((prev) => ({
      ...prev,
      [activeProvider]: {
        ...prev[activeProvider],
        [field]: value,
      },
    }));
    if (step3Error) setStep3Error('');
  }

  function handleResetBaseUrl() {
    const def = DEFAULT_DECISION_PROVIDERS.providers[activeProvider];
    setProviderDraft((prev) => ({
      ...prev,
      [activeProvider]: {
        ...prev[activeProvider],
        model: def.model,
        baseUrl: def.baseUrl,
      },
    }));
  }

  function finishProviderStep(skipped: boolean) {
    if (!skipped) {
      if (!currentProviderCfg.apiKey.trim()) {
        setStep3Error('请先填写 API Key，或点击「暂时跳过」稍后再配置。');
        return;
      }
      if (!/^https?:\/\//i.test(currentProviderCfg.baseUrl.trim())) {
        setStep3Error('Base URL 需要以 http:// 或 https:// 开头。');
        return;
      }
    }
    setStep3Error('');
    setCompletedSkipped(skipped);
    onComplete(
      {
        enabled: !skipped,
        platforms,
        decisionProvider: {
          activeProvider,
          providers: {
            gemini: {
              model: providerDraft.gemini.model.trim() || DEFAULT_DECISION_PROVIDERS.providers.gemini.model,
              baseUrl: providerDraft.gemini.baseUrl.trim() || DEFAULT_DECISION_PROVIDERS.providers.gemini.baseUrl,
            },
            openai: {
              model: providerDraft.openai.model.trim() || DEFAULT_DECISION_PROVIDERS.providers.openai.model,
              baseUrl: providerDraft.openai.baseUrl.trim() || DEFAULT_DECISION_PROVIDERS.providers.openai.baseUrl,
            },
            jev: {
              model: providerDraft.jev.model.trim() || DEFAULT_DECISION_PROVIDERS.providers.jev.model,
              baseUrl: providerDraft.jev.baseUrl.trim() || DEFAULT_DECISION_PROVIDERS.providers.jev.baseUrl,
            },
          },
        },
      },
      skipped,
    );
    setStep(4);
  }

  const enabledPlatformLabels = PLATFORM_ORDER.filter((pid) => platforms[pid].enabled).map(
    (pid) =>
      `${PLATFORM_META[pid].label}（${platforms[pid].mode === 'auto' ? '自动模式' : '标记模式'}）`,
  );

  return (
    <div
      data-testid="onboarding-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/50 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[640px] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-auto">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/icon48.png"
              alt="喷子杀手 Logo"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900">喷子杀手</div>
              <div className="text-[11px] text-slate-400">Troller Breaker</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              data-testid="onboarding-step-indicator"
              className="text-xs font-mono tabular-nums text-slate-500"
            >
              第 {step} / 4 步
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭新手引导"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 4-Segment Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5 px-6 pt-4" aria-hidden="true">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1 rounded-full transition-colors ${
                idx < step
                  ? 'bg-[#D93829]'
                  : idx === step
                    ? 'bg-slate-900'
                    : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {/* Step 1: 理念宣导 */}
        {step === 1 && (
          <div data-testid="onboarding-step-1" className="p-6 sm:p-7 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#D93829]">设计理念</p>
              <h2
                id="onboarding-title"
                className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug text-balance"
              >
                不是为了“审查”，而是为了维护讨论
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                喷子杀手不封杀不同观点，也无意制造信息茧房。我们只是帮你挡住阴阳怪气、无端挑刺与人身攻击，把评论区还给认真交流的人。
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]">
                <div className="text-xs font-semibold text-emerald-700 mb-1.5">始终保留</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  理性反驳、不同观点、善意建议与正常吐槽，再犀利的建设性讨论也会完整留下来。
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]">
                <div className="text-xs font-semibold text-[#D93829] mb-1.5">帮你挡住</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  阴阳怪气、恶意反问、吹毛求疵挑刺、蓄意引战与直接辱骂，拒绝低质情绪垃圾。
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                data-testid="ob-next-1"
                onClick={() => setStep(2)}
                className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                开始配置
              </button>
            </div>
          </div>
        )}

        {/* Step 2: 平台设置 */}
        {step === 2 && (
          <div data-testid="onboarding-step-2" className="p-6 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#D93829]">平台与策略</p>
              <h2
                id="onboarding-title"
                className="text-xl font-bold text-slate-900 leading-snug text-balance"
              >
                选择要守护的平台和执行模式
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                勾选你想监测的平台，并为每个平台单独设置处理方式，之后随时可在设置里调整。
              </p>
            </div>

            <div className="border border-slate-200 rounded-xl p-3.5 bg-[#F8FAFC] text-xs text-slate-600 leading-relaxed space-y-1">
              <p>
                <strong className="text-slate-800">标记模式：</strong>
                仅在插件内标记不友善评论，不删除也不隐藏，由你查看后再决定。
              </p>
              <p>
                <strong className="text-slate-800">自动模式（清理模式）：</strong>
                检测到不友善评论后自动执行平台对应操作（微博删评 · X 隐藏回复 · 即刻折叠并设为不再通知 · Threads 对所有人隐藏）。
              </p>
            </div>

            <div className="space-y-2.5">
              {PLATFORM_ORDER.map((pid) => {
                const cfg = platforms[pid];
                const meta = PLATFORM_META[pid];
                const actionHint =
                  pid === 'weibo'
                    ? '自动删评 / 仅标记'
                    : pid === 'x'
                      ? '自动隐藏回复 (Hide reply) / 仅标记'
                      : pid === 'threads'
                        ? '自动对所有人隐藏 (Hide for everyone) / 仅标记'
                        : '自动折叠 + 不再通知 / 仅标记';
                return (
                  <div
                    key={pid}
                    className="border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white"
                  >
                    <label className="flex items-center gap-3 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        data-testid={`ob-enable-${pid}`}
                        checked={cfg.enabled}
                        onChange={(e) => updatePlatform(pid, { enabled: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-300 accent-[#D93829]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">
                          {meta.label}（{meta.domain}）
                        </div>
                        <div className="text-xs text-slate-500">{actionHint}</div>
                      </div>
                    </label>

                    <select
                      aria-label={`${meta.label}执行模式`}
                      data-testid={`ob-mode-${pid}`}
                      value={cfg.mode}
                      disabled={!cfg.enabled}
                      onChange={(e) =>
                        updatePlatform(pid, {
                          mode: e.target.value === 'auto' ? 'auto' : 'spare',
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg disabled:opacity-45 disabled:bg-slate-100 shrink-0"
                    >
                      <option value="spare">标记模式（仅标记）</option>
                      <option value="auto">自动模式（清理）</option>
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                上一步
              </button>
              <button
                type="button"
                data-testid="ob-next-2"
                onClick={() => setStep(3)}
                className="px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                下一步
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Provider 设置 */}
        {step === 3 && (
          <div data-testid="onboarding-step-3" className="p-6 sm:p-7 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#D93829]">模型接入</p>
              <h2
                id="onboarding-title"
                className="text-xl font-bold text-slate-900 leading-snug text-balance"
              >
                配置决策模型（BYOK 本地直连）
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                API Key 仅保存在你的本地浏览器，不经过任何第三方中转服务器；也可以先跳过稍后再配。
              </p>
            </div>

            {activeProvider === 'gemini' ? (
              <div
                data-testid="ob-gemini-tip"
                className="border border-slate-200 rounded-xl p-3.5 bg-[#F8FAFC] text-xs text-slate-700 leading-relaxed"
              >
                推荐默认使用 Gemini Decision（优先调用 Decision 2，限额满后自动降级至 Decision 1）。持有 Google 账号，即可在{' '}
                <a
                  data-testid="ob-aistudio-link"
                  href="https://aistudio.google.com/app/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-[#D93829] hover:text-[#B92B1E] underline underline-offset-2"
                >
                  AI Studio
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>{' '}
                获取 API Key，目前 Google 免费层级为 Decision 2 和 Decision 1 每个 Key 每日提供 1 万次调用额度，单 Key 可满足每日 2 万条评论检查。
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl p-3.5 bg-[#F8FAFC] text-xs text-slate-600 leading-relaxed">
                已填入官方默认 Base URL，如使用中转站或本地代理可直接修改地址。
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">模型服务商</span>
                  <select
                    data-testid="ob-provider-select"
                    value={activeProvider}
                    onChange={(e) => {
                      setActiveProvider(e.target.value as DecisionProviderId);
                      setStep3Error('');
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg"
                  >
                    {PROVIDER_ORDER.map((pid) => (
                      <option key={pid} value={pid}>
                        {DECISION_PROVIDER_META[pid].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">模型名称</span>
                  <input
                    type="text"
                    value={currentProviderCfg.model}
                    onChange={(e) => updateProviderField('model', e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="ob-base-url-input" className="text-xs font-medium text-slate-700">
                    API 地址（Base URL，支持中转站/本地代理）
                  </label>
                  <button
                    type="button"
                    onClick={handleResetBaseUrl}
                    className="text-xs font-medium text-[#D93829] hover:text-[#B92B1E]"
                  >
                    恢复官方地址
                  </button>
                </div>
                <input
                  id="ob-base-url-input"
                  type="text"
                  value={currentProviderCfg.baseUrl}
                  onChange={(e) => updateProviderField('baseUrl', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">API Key（仅保存在本地）</span>
                <input
                  type="password"
                  data-testid="ob-apikey-input"
                  value={currentProviderCfg.apiKey}
                  onChange={(e) => updateProviderField('apiKey', e.target.value)}
                  placeholder="填入该服务商的 API Key"
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg"
                />
              </label>

              {step3Error && (
                <p role="alert" data-testid="ob-step3-error" className="text-xs font-medium text-[#D93829]">
                  {step3Error}
                </p>
              )}

              <p className="text-xs text-slate-500">
                若点击「暂时跳过」，插件右上角的自动检测总开关将保持关闭，不会在后台消耗请求。
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                上一步
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="ob-skip-btn"
                  onClick={() => finishProviderStep(true)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  暂时跳过
                </button>
                <button
                  type="button"
                  data-testid="ob-save-btn"
                  onClick={() => finishProviderStep(false)}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] rounded-lg transition-colors whitespace-nowrap"
                >
                  完成并开启自动检测
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: 完成页 */}
        {step === 4 && (
          <div data-testid="onboarding-step-4" className="p-6 sm:p-8 flex flex-col items-center text-center space-y-5">
            <img
              src="/icons/icon128.png"
              alt="喷子杀手 Logo"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl"
            />
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#D93829]">准备就绪</p>
              <h2
                id="onboarding-title"
                data-testid="ob-final-headline"
                className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight"
              >
                保持理性，享受讨论。
              </h2>
              <p data-testid="ob-final-sub" className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {completedSkipped
                  ? '你已跳过模型配置，插件右上角的「自动检测」总开关当前未启用；随时可在「策略与设置」补填 API Key 并开启。'
                  : '配置已生效，插件右上角的「自动检测」总开关已为你开启。'}
              </p>
            </div>

            <div className="w-full border border-slate-200 rounded-xl bg-[#F8FAFC] divide-y divide-slate-200 text-left text-xs">
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500 shrink-0">已启用平台</span>
                <span className="font-semibold text-slate-900 text-right">
                  {enabledPlatformLabels.length > 0 ? enabledPlatformLabels.join(' · ') : '暂未勾选'}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500 shrink-0">决策模型</span>
                <span className="font-semibold text-slate-900 text-right">
                  {completedSkipped
                    ? '暂未配置 API Key（已跳过）'
                    : DECISION_PROVIDER_META[activeProvider].label}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500 shrink-0">自动检测总开关</span>
                <span
                  data-testid="ob-summary-switch"
                  className={`font-semibold text-right ${
                    completedSkipped ? 'text-slate-500' : 'text-emerald-700'
                  }`}
                >
                  {completedSkipped ? '未启用' : '已开启'}
                </span>
              </div>
            </div>

            <div className="w-full pt-4 border-t border-slate-200 flex flex-col items-center gap-3">
              <button
                type="button"
                data-testid="ob-finish-btn"
                onClick={onClose}
                className="px-6 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                进入评论队列
              </button>
              <div
                data-testid="ob-author-links"
                className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-500"
              >
                <span>由 @评论尸 制作</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <a
                  href="https://1q43.blog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#D93829] hover:underline underline-offset-2"
                >
                  个人博客 (1q43.blog)
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <a
                  href="https://x.com/JeffreyCalm"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#D93829] hover:underline underline-offset-2"
                >
                  X (@JeffreyCalm)
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
