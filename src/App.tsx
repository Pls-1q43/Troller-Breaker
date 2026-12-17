import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Compass,
  Download,
  FileCode2,
  Menu,
  ScrollText,
  SlidersHorizontal,
  UserX,
  X,
} from 'lucide-react';
import { MonitorView } from './components/MonitorView';
import { PotentialTrollsView } from './components/PotentialTrollsView';
import { PolicyView } from './components/PolicyView';
import { AuditLogView } from './components/AuditLogView';
import { ExtensionStudioView } from './components/ExtensionStudioView';
import { OnboardingModal } from './components/OnboardingModal';
import {
  EXTENSION_ZIP_FILENAME,
  buildClientExtensionZipBlob,
} from './lib/clientExtensionZip';
import {
  DECISION_PROVIDER_META,
  DEFAULT_POLICY_CONFIG,
  createSeedWeiboComments,
  isSelfAccountComment,
  isUserWhitelisted,
  isValidPlatformId,
  normalizeDecisionProviderSettings,
  normalizeExtensionLanguage,
  normalizePlatformConfigs,
} from './lib/policy';
import type {
  DecisionBreakdown,
  GuardPolicyConfig,
  PlatformId,
  PolicyEvaluationResult,
  WeiboCommentItem,
} from './lib/types';

type NavSection = 'monitor' | 'trolls' | 'policy' | 'logs' | 'extension';

const STORAGE_POLICY_KEY = 'comment_guard_policy_v3';
const STORAGE_COMMENTS_KEY = 'comment_guard_comments_v5';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Activity }[] = [
  { id: 'monitor', label: '评论队列', icon: Activity },
  { id: 'trolls', label: '潜在喷子列表', icon: UserX },
  { id: 'policy', label: '策略与设置', icon: SlidersHorizontal },
  { id: 'logs', label: '处理记录', icon: ScrollText },
  { id: 'extension', label: 'Chrome 插件与源码', icon: FileCode2 },
];

function loadInitialPolicy(): GuardPolicyConfig {
  try {
    const raw = localStorage.getItem(STORAGE_POLICY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuardPolicyConfig>;
      const platforms = normalizePlatformConfigs(parsed.platforms, parsed.dryRun);
      const rawPoll = Number(parsed.pollIntervalMinutes);
      const pollIntervalMinutes = [1, 5, 10, 15].includes(rawPoll)
        ? rawPoll
        : DEFAULT_POLICY_CONFIG.pollIntervalMinutes;
      return {
        ...DEFAULT_POLICY_CONFIG,
        ...parsed,
        pollIntervalMinutes,
        platforms,
        language: normalizeExtensionLanguage(parsed.language),
        decisionProvider: normalizeDecisionProviderSettings(parsed.decisionProvider),
        autoWhitelistSelf:
          typeof parsed.autoWhitelistSelf === 'boolean'
            ? parsed.autoWhitelistSelf
            : DEFAULT_POLICY_CONFIG.autoWhitelistSelf,
        selfAccounts: {
          ...DEFAULT_POLICY_CONFIG.selfAccounts,
          ...parsed.selfAccounts,
        },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_POLICY_CONFIG,
    platforms: {
      weibo: { ...DEFAULT_POLICY_CONFIG.platforms.weibo },
      x: { ...DEFAULT_POLICY_CONFIG.platforms.x },
      jike: { ...DEFAULT_POLICY_CONFIG.platforms.jike },
      threads: { ...DEFAULT_POLICY_CONFIG.platforms.threads },
    },
    decisionProvider: normalizeDecisionProviderSettings(DEFAULT_POLICY_CONFIG.decisionProvider),
  };
}

function loadInitialComments(): WeiboCommentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_COMMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WeiboCommentItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((c) => ({
          ...c,
          platform: isValidPlatformId(c.platform) ? c.platform : 'weibo',
          status: c.status === 'scanning' ? 'pending' : c.status,
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return createSeedWeiboComments();
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('monitor');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [policy, setPolicy] = useState<GuardPolicyConfig>(loadInitialPolicy);
  const [comments, setComments] = useState<WeiboCommentItem[]>(loadInitialComments);
  const [isBatchScanning, setIsBatchScanning] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [zipBlobUrl, setZipBlobUrl] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const latestZipUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      buildClientExtensionZipBlob(policy)
        .then((blob) => {
          if (cancelled) return;
          const nextUrl = URL.createObjectURL(blob);
          const prevUrl = latestZipUrlRef.current;
          latestZipUrlRef.current = nextUrl;
          setZipBlobUrl(nextUrl);
          if (prevUrl) {
            setTimeout(() => URL.revokeObjectURL(prevUrl), 60_000);
          }
        })
        .catch(() => {
          // On-demand fallback in handleDownloadZip will surface any error
        });
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [policy]);

  useEffect(() => {
    return () => {
      if (latestZipUrlRef.current) {
        URL.revokeObjectURL(latestZipUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_POLICY_KEY, JSON.stringify(policy));
    } catch {
      // ignore
    }
  }, [policy]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COMMENTS_KEY, JSON.stringify(comments));
    } catch {
      // ignore
    }
  }, [comments]);

  function handleUpdatePolicy(patch: Partial<GuardPolicyConfig>) {
    setPolicy((prev) => {
      const nextPlatforms = patch.platforms
        ? normalizePlatformConfigs(patch.platforms, patch.dryRun)
        : prev.platforms;
      const nextProvider = patch.decisionProvider
        ? normalizeDecisionProviderSettings(patch.decisionProvider)
        : prev.decisionProvider;
      return {
        ...prev,
        ...patch,
        language: patch.language ? normalizeExtensionLanguage(patch.language) : prev.language,
        decisionProvider: nextProvider,
        platforms: nextPlatforms,
        dryRun: nextPlatforms.weibo.mode === 'spare',
      };
    });
  }

  function handleResetPolicy() {
    setPolicy({
      ...DEFAULT_POLICY_CONFIG,
      platforms: {
        weibo: { ...DEFAULT_POLICY_CONFIG.platforms.weibo },
        x: { ...DEFAULT_POLICY_CONFIG.platforms.x },
        jike: { ...DEFAULT_POLICY_CONFIG.platforms.jike },
        threads: { ...DEFAULT_POLICY_CONFIG.platforms.threads },
      },
      decisionProvider: normalizeDecisionProviderSettings(DEFAULT_POLICY_CONFIG.decisionProvider),
    });
  }

  async function evaluateCommentById(
    target: WeiboCommentItem,
    activePolicy: GuardPolicyConfig,
  ) {
    // 博主本人或白名单直接本地跳过检测（不请求模型）
    if (
      isSelfAccountComment(target, activePolicy) ||
      isUserWhitelisted(target, activePolicy.whitelistUsers)
    ) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === target.id
            ? { ...c, status: 'whitelisted', errorMessage: undefined }
            : c,
        ),
      );
      return;
    }

    setComments((prev) =>
      prev.map((c) =>
        c.id === target.id ? { ...c, status: 'scanning', errorMessage: undefined } : c,
      ),
    );

    try {
      const res = await fetch('/api/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: {
            id: target.id,
            platform: target.platform,
            authorName: target.authorName,
            authorUid: target.authorUid,
            text: target.text,
            postExcerpt: target.postExcerpt,
          },
          policy: activePolicy,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        skippedModel?: boolean;
        decision?: DecisionBreakdown;
        evaluation?: PolicyEvaluationResult;
        error?: string;
      };

      if (!res.ok || !payload.evaluation || (!payload.skippedModel && !payload.decision)) {
        throw new Error(payload.error || `判定接口返回异常 (${res.status})`);
      }

      setComments((prev) =>
        prev.map((c) =>
          c.id === target.id
            ? {
                ...c,
                status: payload.evaluation!.actionStatus,
                decision: payload.decision,
                errorMessage: undefined,
              }
            : c,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '调用 Gemini Decision 失败';
      setComments((prev) =>
        prev.map((c) =>
          c.id === target.id ? { ...c, status: 'error', errorMessage: msg } : c,
        ),
      );
    }
  }

  async function handleScanOne(commentId: string) {
    const target = comments.find((c) => c.id === commentId);
    if (!target) return;
    await evaluateCommentById(target, policy);
  }

  async function handleScanAllPending() {
    const queue = comments.filter(
      (c) =>
        (c.status === 'pending' || c.status === 'error') &&
        policy.platforms[c.platform]?.enabled !== false,
    );
    if (queue.length === 0) return;
    setIsBatchScanning(true);
    try {
      for (const item of queue) {
        await evaluateCommentById(item, policy);
      }
    } finally {
      setIsBatchScanning(false);
    }
  }

  async function handleAddAndScanCustom(input: {
    platform: PlatformId;
    authorName: string;
    text: string;
    postExcerpt: string;
  }) {
    const sourceMap: Record<PlatformId, string> = {
      weibo: '微博网页版',
      x: 'X Replies',
      jike: '即刻网页版',
      threads: 'Threads Replies',
    };
    const newComment: WeiboCommentItem = {
      id: `${input.platform}_${Date.now().toString().slice(-8)}`,
      platform: input.platform,
      authorName: input.authorName,
      authorUid: String(Math.floor(1000000000 + Math.random() * 8999999999)),
      text: input.text,
      postExcerpt: input.postExcerpt || '（手动测试评论）',
      createdAt: new Date().toISOString(),
      sourceLabel: sourceMap[input.platform],
      status: 'pending',
    };
    setComments((prev) => [newComment, ...prev]);
    await evaluateCommentById(newComment, policy);
  }

  function handleRestoreComment(commentId: string) {
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, status: 'restored' } : c)),
    );
  }

  /**
   * Enforce platform-specific cleanup on selected IDs:
   * - Weibo => deleted
   * - X => hidden (Hide reply)
   * - Jike => collapsed (折叠 + 不再通知)
   * - Threads => hidden (Hide for everyone / 对所有人隐藏)
   */
  function handleEnforceComments(commentIds: string[]) {
    if (commentIds.length === 0) return;
    const targetSet = new Set(commentIds);
    setComments((prev) =>
      prev.map((c) =>
        targetSet.has(c.id)
          ? {
              ...c,
              status:
                c.platform === 'x' || c.platform === 'threads'
                  ? 'hidden'
                  : c.platform === 'jike'
                    ? 'collapsed'
                    : 'deleted',
            }
          : c,
      ),
    );
  }

  function handleResetSamples() {
    setComments(createSeedWeiboComments());
  }

  function handleClearEvaluated() {
    setComments((prev) => prev.filter((c) => c.status === 'pending' || c.status === 'scanning'));
  }

  function handleAddWhitelist(identifier: string) {
    const cleaned = identifier.trim().replace(/^@/, '');
    if (!cleaned) return;
    setPolicy((prev) => {
      const exists = prev.whitelistUsers.some(
        (u) => u.trim().replace(/^@/, '').toLowerCase() === cleaned.toLowerCase(),
      );
      if (exists) return prev;
      return { ...prev, whitelistUsers: [...prev.whitelistUsers, cleaned] };
    });
  }

  function handleDismissAuthorHistory(platform: PlatformId, authorUid: string, authorName: string) {
    const targetUid = authorUid.trim().toLowerCase();
    const targetName = authorName.trim().replace(/^@/, '').toLowerCase();
    setComments((prev) =>
      prev.filter((c) => {
        if (c.platform !== platform) return true;
        if (
          c.status !== 'deleted' &&
          c.status !== 'hidden' &&
          c.status !== 'collapsed' &&
          c.status !== 'dry_run_flagged'
        ) {
          return true;
        }
        const cUid = (c.authorUid || '').trim().toLowerCase();
        const cName = (c.authorName || '').trim().replace(/^@/, '').toLowerCase();
        if (targetUid && cUid && targetUid === cUid) return false;
        if (targetName && cName && targetName === cName) return false;
        return true;
      }),
    );
  }

  async function handleDownloadZip() {
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const blob = await buildClientExtensionZipBlob(policy);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = EXTENSION_ZIP_FILENAME;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : '打包下载压缩包失败');
    } finally {
      setIsDownloading(false);
    }
  }

  const currentNavMeta = NAV_ITEMS.find((item) => item.id === activeNav)!;

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <a
            href="#monitor"
            onClick={(e) => {
              e.preventDefault();
              setActiveNav('monitor');
            }}
            className="flex items-center gap-3 text-slate-900 whitespace-nowrap"
          >
            <img
              src="/icons/icon128.png"
              alt="喷子杀手 Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg shrink-0"
            />
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold tracking-tight">喷子杀手</span>
              <span className="text-[11px] font-medium text-slate-400 tracking-wide">Troller Breaker</span>
            </span>
          </a>
        </div>

        <nav aria-label="主导航" className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <button
            type="button"
            data-testid="open-onboarding-btn"
            onClick={() => setOnboardingOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-[#D93829] shrink-0" aria-hidden="true" />
            <span>新手引导</span>
          </button>
          <div className="text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-700 truncate">
              决策引擎：{DECISION_PROVIDER_META[policy.decisionProvider.activeProvider].label}
            </p>
            <p>支持平台：微博 · X · 即刻 · Threads</p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/icon48.png"
                  alt="喷子杀手 Logo"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md shrink-0"
                />
                <span className="text-base font-bold text-slate-900">喷子杀手</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="关闭导航菜单"
                className="p-2 text-slate-600 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="移动端主导航" className="p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="mt-auto p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setOnboardingOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-[#D93829] shrink-0" aria-hidden="true" />
                <span>新手引导</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="打开导航菜单"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <nav aria-label="页面路径" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">喷子杀手</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{currentNavMeta.label}</h1>
            </nav>
          </div>

          {zipBlobUrl && !isDownloading ? (
            <a
              href={zipBlobUrl}
              download={EXTENSION_ZIP_FILENAME}
              data-testid="header-download-btn"
              onClick={() => setDownloadError(null)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              下载 Chrome 插件
            </a>
          ) : (
            <button
              type="button"
              data-testid="header-download-btn"
              onClick={handleDownloadZip}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {isDownloading ? '打包中…' : '下载 Chrome 插件'}
            </button>
          )}
        </header>

        {downloadError && (
          <div
            role="alert"
            className="px-4 sm:px-8 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-xs sm:text-sm flex items-center justify-between gap-3"
          >
            <span>{downloadError}</span>
            <button
              type="button"
              aria-label="关闭错误提示"
              onClick={() => setDownloadError(null)}
              className="p-1 text-red-700 hover:bg-red-100 rounded"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {activeNav === 'monitor' && (
            <MonitorView
              comments={comments}
              policy={policy}
              isBatchScanning={isBatchScanning}
              onScanOne={handleScanOne}
              onScanAllPending={handleScanAllPending}
              onAddAndScanCustom={handleAddAndScanCustom}
              onDeleteComments={handleEnforceComments}
              onRestoreComment={handleRestoreComment}
              onResetSamples={handleResetSamples}
            />
          )}

          {activeNav === 'trolls' && (
            <PotentialTrollsView
              comments={comments}
              policy={policy}
              onAddWhitelist={handleAddWhitelist}
              onDismissAuthorHistory={handleDismissAuthorHistory}
            />
          )}

          {activeNav === 'policy' && (
            <PolicyView
              policy={policy}
              comments={comments}
              onUpdatePolicy={handleUpdatePolicy}
              onResetPolicy={handleResetPolicy}
            />
          )}

          {activeNav === 'logs' && (
            <AuditLogView
              comments={comments}
              onClearEvaluated={handleClearEvaluated}
            />
          )}

          {activeNav === 'extension' && (
            <ExtensionStudioView
              policy={policy}
              comments={comments}
              zipBlobUrl={zipBlobUrl}
              isDownloading={isDownloading}
              downloadError={downloadError}
              onDownloadZip={handleDownloadZip}
              onOpenOnboarding={() => setOnboardingOpen(true)}
            />
          )}
        </main>
      </div>

      <OnboardingModal
        open={onboardingOpen}
        policy={policy}
        onClose={() => setOnboardingOpen(false)}
        onComplete={(patch) => handleUpdatePolicy(patch)}
      />
    </div>
  );
}
