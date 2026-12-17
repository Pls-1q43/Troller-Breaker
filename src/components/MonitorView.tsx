import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  EyeOff,
  Play,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  PLATFORM_META,
  PLATFORM_ORDER,
  type ActionStatus,
  type GuardPolicyConfig,
  type PlatformId,
  type WeiboCommentItem,
} from '../lib/types';
import {
  BATCH_CLEAN_CHUNK_SIZE,
  BATCH_CLEAN_DELAY_MS,
  chunkArray,
  formatTimeShort,
  isFriendlyCommentItem,
  sanitizeHttpUrl,
} from '../lib/policy';

interface MonitorViewProps {
  comments: WeiboCommentItem[];
  policy: GuardPolicyConfig;
  isBatchScanning: boolean;
  onScanOne: (commentId: string) => Promise<void>;
  onScanAllPending: () => Promise<void>;
  onAddAndScanCustom: (input: {
    platform: PlatformId;
    authorName: string;
    text: string;
    postExcerpt: string;
  }) => Promise<void>;
  onDeleteComments: (commentIds: string[]) => void;
  onRestoreComment: (commentId: string) => void;
  onResetSamples: () => void;
}

const STATUS_DISPLAY: Record<
  ActionStatus,
  { label: string; textClass: string }
> = {
  pending: { label: '待检测', textClass: 'text-slate-500' },
  scanning: { label: '检测中…', textClass: 'text-slate-700 font-medium' },
  deleted: { label: '已删除', textClass: 'text-[#D93829] font-semibold' },
  hidden: { label: '已隐藏回复', textClass: 'text-[#D93829] font-semibold' },
  collapsed: { label: '已折叠 + 不再通知', textClass: 'text-[#D93829] font-semibold' },
  dry_run_flagged: { label: '已标记', textClass: 'text-amber-700 font-semibold' },
  kept: { label: '已保留', textClass: 'text-emerald-700 font-semibold' },
  whitelisted: { label: '白名单跳过', textClass: 'text-slate-600 font-medium' },
  restored: { label: '已恢复', textClass: 'text-slate-700 font-medium' },
  error: { label: '检测失败', textClass: 'text-[#D93829] font-semibold' },
};

const PLATFORM_TEXT_CLASS: Record<PlatformId, string> = {
  weibo: 'text-[#D93829] font-semibold',
  x: 'text-slate-900 font-semibold',
  jike: 'text-amber-700 font-semibold',
  threads: 'text-violet-700 font-semibold',
};

const QUICK_PRESETS: {
  label: string;
  platform: PlatformId;
  authorName: string;
  text: string;
  postExcerpt: string;
}[] = [
  {
    label: '微博讽刺示例',
    platform: 'weibo',
    authorName: '匿名杠精',
    text: '真是大开眼界了，这种初中生水平的东西居然还有脸拿出来当教程卖弄？',
    postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
  },
  {
    label: 'X 英文挑刺示例',
    platform: 'x',
    authorName: 'snarky_dev_99',
    text: 'Imagine posting a perf guide when your own demo drops frames like 2005. Pure engagement farming.',
    postExcerpt: 'Just published our 2026 frontend performance checklist for React SPAs.',
  },
  {
    label: '即刻引战示例',
    platform: 'jike',
    authorName: '匿名杠精即友',
    text: '真服了，这种小学生常识还当干货发圈子？为了蹭精选脸都不要了吧。',
    postExcerpt: '独立开发三个月复盘：从 0 到前 100 位付费用户踩过的 4 个坑。',
  },
  {
    label: 'Threads 嘲讽示例',
    platform: 'threads',
    authorName: 'cynical_threader',
    text: 'Honestly hilarious that you call this a "case study" when it reads like an AI-generated motivational poster.',
    postExcerpt: 'Notes from shipping our solo SaaS product to the first 500 paying users.',
  },
  {
    label: '友善交流示例',
    platform: 'weibo',
    authorName: '晴天小筑',
    text: '很有启发！顺便请教一下，如果图片特别多的话是不是建议配合懒加载一起用？',
    postExcerpt: '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
  },
];

export function MonitorView({
  comments,
  policy,
  isBatchScanning,
  onScanOne,
  onScanAllPending,
  onAddAndScanCustom,
  onDeleteComments,
  onRestoreComment,
  onResetSamples,
}: MonitorViewProps) {
  const [platform, setPlatform] = useState<PlatformId>('weibo');
  const [authorName, setAuthorName] = useState('测试评论用户');
  const [text, setText] = useState('');
  const [postExcerpt, setPostExcerpt] = useState(
    '分享一份自己整理的前端性能优化排查笔记，希望对大家日常项目有帮助。',
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingCustom, setSubmittingCustom] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'flagged' | 'cleaned' | 'kept'>('all');
  const [queuePage, setQueuePage] = useState(1);
  const [queuePageSize, setQueuePageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBatchEnforcing, setIsBatchEnforcing] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [friendlyConfirmState, setFriendlyConfirmState] = useState<{
    allIds: string[];
    unfriendlyIds: string[];
    friendlyItems: WeiboCommentItem[];
  } | null>(null);

  useEffect(() => {
    if (!friendlyConfirmState) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setFriendlyConfirmState(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [friendlyConfirmState]);

  const enabledPlatformLabels = PLATFORM_ORDER.filter((p) => policy.platforms[p]?.enabled).map(
    (p) => PLATFORM_META[p].label,
  );
  const pendingEnabledCount = comments.filter(
    (c) =>
      (c.status === 'pending' || c.status === 'error') &&
      policy.platforms[c.platform]?.enabled !== false,
  ).length;
  const scannedCount = comments.filter(
    (c) => c.status !== 'pending' && c.status !== 'scanning',
  ).length;
  const deletedCount = comments.filter((c) => c.status === 'deleted').length;
  const xHiddenCount = comments.filter((c) => c.status === 'hidden' && c.platform === 'x').length;
  const threadsHiddenCount = comments.filter(
    (c) => c.status === 'hidden' && c.platform === 'threads',
  ).length;
  const hiddenCount = xHiddenCount + threadsHiddenCount;
  const collapsedCount = comments.filter((c) => c.status === 'collapsed').length;
  const flaggedCount = comments.filter((c) => c.status === 'dry_run_flagged').length;

  const visibleComments = comments.filter((item) => {
    if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
    if (filterStatus === 'all') return true;
    if (filterStatus === 'pending') {
      return item.status === 'pending' || item.status === 'scanning' || item.status === 'error';
    }
    if (filterStatus === 'flagged') return item.status === 'dry_run_flagged';
    if (filterStatus === 'cleaned') {
      return item.status === 'deleted' || item.status === 'hidden' || item.status === 'collapsed';
    }
    return item.status === 'kept' || item.status === 'whitelisted' || item.status === 'restored';
  });

  const totalPages = Math.max(1, Math.ceil(visibleComments.length / queuePageSize));
  const safeQueuePage = Math.min(queuePage, totalPages);
  const pagedComments = visibleComments.slice(
    (safeQueuePage - 1) * queuePageSize,
    safeQueuePage * queuePageSize,
  );

  const isCleanedStatus = (s: ActionStatus) =>
    s === 'deleted' || s === 'hidden' || s === 'collapsed';
  const selectableVisible = pagedComments.filter((c) => !isCleanedStatus(c.status));
  const validSelectedIds = selectedIds.filter((id) => {
    const found = comments.find((c) => c.id === id);
    return found && !isCleanedStatus(found.status);
  });
  const selectedSet = new Set(validSelectedIds);
  const allVisibleSelected =
    selectableVisible.length > 0 &&
    selectableVisible.every((c) => selectedSet.has(c.id));

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleToggleSelectAllVisible(checked: boolean) {
    if (checked) {
      const merged = new Set([...validSelectedIds, ...selectableVisible.map((c) => c.id)]);
      setSelectedIds(Array.from(merged));
    } else {
      const visibleIds = new Set(selectableVisible.map((c) => c.id));
      setSelectedIds(validSelectedIds.filter((id) => !visibleIds.has(id)));
    }
  }

  function handleSelectAllUnfriendly() {
    const unfriendlyIds = comments
      .filter(
        (c) =>
          !isCleanedStatus(c.status) &&
          (c.status === 'dry_run_flagged' ||
            (c.decision && c.decision.isUnfriendlyProb >= policy.unfriendlyThreshold)),
      )
      .map((c) => c.id);
    setSelectedIds(unfriendlyIds);
  }

  async function executeBatchEnforce(ids: string[]) {
    if (ids.length === 0 || isBatchEnforcing) return;
    const chunks = chunkArray(ids, BATCH_CLEAN_CHUNK_SIZE);
    if (chunks.length <= 1) {
      onDeleteComments(ids);
      const doneSet = new Set(ids);
      setSelectedIds((prev) => prev.filter((id) => !doneSet.has(id)));
      return;
    }

    setIsBatchEnforcing(true);
    try {
      const delaySec = Math.round(BATCH_CLEAN_DELAY_MS / 1000);
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        setBatchProgressText(
          `分批处理中：第 ${i + 1} / ${chunks.length} 批（每批最多 ${BATCH_CLEAN_CHUNK_SIZE} 条）…`,
        );
        onDeleteComments(chunk);
        const chunkSet = new Set(chunk);
        setSelectedIds((prev) => prev.filter((id) => !chunkSet.has(id)));
        if (i < chunks.length - 1) {
          setBatchProgressText(
            `第 ${i + 1} / ${chunks.length} 批已完成，${delaySec} 秒后继续下一批…`,
          );
          await new Promise((resolve) => setTimeout(resolve, BATCH_CLEAN_DELAY_MS));
        }
      }
      setBatchProgressText(`分批处理完成，共处理 ${ids.length} 条评论。`);
      setTimeout(() => setBatchProgressText(null), 3500);
    } finally {
      setIsBatchEnforcing(false);
    }
  }

  function handleBatchEnforceSelected() {
    if (validSelectedIds.length === 0 || isBatchEnforcing) return;
    const selectedItems = validSelectedIds
      .map((id) => comments.find((c) => c.id === id))
      .filter((c): c is WeiboCommentItem => Boolean(c));
    const friendlyItems = selectedItems.filter((c) =>
      isFriendlyCommentItem(c, policy.unfriendlyThreshold),
    );
    if (friendlyItems.length > 0) {
      const friendlyIdSet = new Set(friendlyItems.map((c) => c.id));
      const unfriendlyIds = validSelectedIds.filter((id) => !friendlyIdSet.has(id));
      setFriendlyConfirmState({
        allIds: validSelectedIds,
        unfriendlyIds,
        friendlyItems,
      });
      return;
    }
    void executeBatchEnforce(validSelectedIds);
  }

  function handleEnforceSingle(id: string) {
    onDeleteComments([id]);
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  }

  async function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setFormError('请输入需要测试的评论或回复内容。');
      return;
    }
    setFormError(null);
    setSubmittingCustom(true);
    try {
      await onAddAndScanCustom({
        platform,
        authorName: authorName.trim() || `${PLATFORM_META[platform].label}用户`,
        text: text.trim(),
        postExcerpt: postExcerpt.trim(),
      });
      setText('');
    } finally {
      setSubmittingCustom(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <section
        aria-label="评论监测统计"
        className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">已检测评论</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums" data-testid="stat-scanned">
            {scannedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            待检测 {pendingEnabledCount} 条
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">已处理评论</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#D93829] tabular-nums" data-testid="stat-handled">
            {deletedCount + hiddenCount + collapsedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            微博删 {deletedCount} · X 隐藏 {xHiddenCount} · 即刻折叠 {collapsedCount} · Threads 隐藏 {threadsHiddenCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">已标记（待确认）</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-700 tabular-nums" data-testid="stat-flagged">
            {flaggedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            已开启：{enabledPlatformLabels.length > 0 ? enabledPlatformLabels.join(' · ') : '无'}
          </p>
        </div>
      </section>

      {/* Live Comment Tester */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              单条评论测试
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              输入一条评论试试效果，查看模型打分以及对应平台的处理动作（微博删评 · X 隐藏回复 · 即刻折叠+不再通知 · Threads 对所有人隐藏）。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPlatform(preset.platform);
                  setAuthorName(preset.authorName);
                  setText(preset.text);
                  setPostExcerpt(preset.postExcerpt);
                  setFormError(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCustomSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="custom-platform" className="block text-xs font-medium text-slate-700 mb-1.5">
                目标平台
              </label>
              <select
                id="custom-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="weibo">微博（删除）</option>
                <option value="x">X（Hide reply）</option>
                <option value="jike">即刻（折叠 + 不再通知）</option>
                <option value="threads">Threads（对所有人隐藏）</option>
              </select>
            </div>
            <div>
              <label htmlFor="custom-author" className="block text-xs font-medium text-slate-700 mb-1.5">
                评论者昵称 / Handle
              </label>
              <input
                id="custom-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="例如：匿名路人 或 snarky_dev"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="custom-post" className="block text-xs font-medium text-slate-700 mb-1.5">
                原帖正文上下文（可选）
              </label>
              <input
                id="custom-post"
                type="text"
                value={postExcerpt}
                onChange={(e) => setPostExcerpt(e.target.value)}
                placeholder="输入被评论的原帖内容，有助于模型结合语境识别反话讽刺"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="custom-comment" className="block text-xs font-medium text-slate-700 mb-1.5">
              收到的新评论 / 回复内容
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="custom-comment"
                type="text"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="输入一条模拟收到的评论或 X 回复，例如：就这水平也好意思发出来？"
                className="flex-1 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-500"
              />
              <button
                type="submit"
                disabled={submittingCustom}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 text-sm font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {submittingCustom ? '检测中…' : '开始检测'}
              </button>
            </div>
            {formError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#D93829]">
                {formError}
              </p>
            )}
          </div>
        </form>
      </section>

      {/* Unified Multi-Platform Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900 whitespace-nowrap">
              评论队列
            </h2>

            <div
              role="tablist"
              aria-label="按平台筛选评论"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: '全部平台' },
                  { id: 'weibo', label: '微博' },
                  { id: 'x', label: 'X' },
                  { id: 'jike', label: '即刻' },
                  { id: 'threads', label: 'Threads' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={platformFilter === tab.id}
                  onClick={() => {
                    setPlatformFilter(tab.id);
                    setQueuePage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    platformFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              role="tablist"
              aria-label="按状态筛选评论"
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: '全部状态' },
                  { id: 'pending', label: '待检测' },
                  { id: 'flagged', label: '已标记' },
                  { id: 'cleaned', label: '已处理' },
                  { id: 'kept', label: '已保留' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === tab.id}
                  onClick={() => {
                    setFilterStatus(tab.id);
                    setQueuePage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filterStatus === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onResetSamples}
              disabled={isBatchScanning}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              重置示例
            </button>
            <button
              type="button"
              onClick={onScanAllPending}
              disabled={isBatchScanning || pendingEnabledCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {isBatchScanning
                ? '检测中…'
                : `检测待检评论 (${pendingEnabledCount})`}
            </button>
          </div>
        </div>

        {/* Bulk Selection Toolbar */}
        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={(e) => handleToggleSelectAllVisible(e.target.checked)}
                disabled={selectableVisible.length === 0}
                className="w-4 h-4 accent-[#D93829] rounded"
              />
              全选当前页
            </label>
            <button
              type="button"
              onClick={handleSelectAllUnfriendly}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              勾选不友善评论
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              disabled={validSelectedIds.length === 0}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              取消全选
            </button>
            <span className="text-xs text-slate-500 tabular-nums">
              已选 {validSelectedIds.length} 条（微博删评 · X 隐藏 · 即刻折叠免打扰 · Threads 对所有人隐藏）
            </span>
          </div>

          <button
            type="button"
            onClick={handleBatchEnforceSelected}
            disabled={validSelectedIds.length === 0 || isBatchEnforcing}
            data-testid="batch-enforce-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {isBatchEnforcing ? '分批处理中…' : `处理选中 (${validSelectedIds.length})`}
          </button>
        </div>

        {batchProgressText && (
          <div
            role="status"
            data-testid="batch-progress-banner"
            className="px-6 py-2.5 border-b border-amber-200 bg-amber-50 text-xs font-medium text-amber-900"
          >
            {batchProgressText}
          </div>
        )}

        {visibleComments.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-500">当前筛选条件下暂无评论记录。</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200" data-testid="comment-stream">
            {pagedComments.map((item) => {
              const platMeta = PLATFORM_META[item.platform];
              const statusMeta =
                item.platform === 'threads' && item.status === 'hidden'
                  ? { label: '已对所有人隐藏', textClass: 'text-[#D93829] font-semibold' }
                  : STATUS_DISPLAY[item.status];
              const isExpanded = expandedId === item.id;
              const isCleaned = isCleanedStatus(item.status);
              const isSelected = selectedSet.has(item.id);
              const isPlatformDisabled = !policy.platforms[item.platform]?.enabled;
              const probPct = item.decision
                ? Math.round(item.decision.isUnfriendlyProb * 1000) / 10
                : null;
              const thresholdPct = Math.round(policy.unfriendlyThreshold * 100);

              return (
                <li
                  key={item.id}
                  className={`px-6 py-5 transition-colors ${
                    isCleaned
                      ? 'bg-slate-50/70'
                      : isSelected
                        ? 'bg-red-50/40'
                        : 'bg-white hover:bg-slate-50/40'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="min-w-0 flex-1 flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isCleaned}
                        onChange={() => toggleSelectOne(item.id)}
                        aria-label={`选择 ${platMeta.label} @${item.authorName} 的评论`}
                        className="mt-1 w-4 h-4 accent-[#D93829] rounded shrink-0 disabled:opacity-40"
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className={PLATFORM_TEXT_CLASS[item.platform]}>
                            {platMeta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-900">@{item.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatTimeShort(item.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.sourceLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={statusMeta.textClass}>{statusMeta.label}</span>
                          {sanitizeHttpUrl(item.commentUrl) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <a
                                href={sanitizeHttpUrl(item.commentUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`comment-link-${item.id}`}
                                className="inline-flex items-center gap-0.5 text-slate-600 hover:text-[#D93829] hover:underline underline-offset-2 transition-colors"
                              >
                                查看评论
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            </>
                          )}
                          {isPlatformDisabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-400">该平台已关闭自动监测</span>
                            </>
                          )}
                        </div>

                        <p
                          className={`text-sm leading-relaxed ${
                            isCleaned ? 'text-slate-400 line-through' : 'text-slate-900'
                          }`}
                        >
                          {item.text}
                        </p>

                        {sanitizeHttpUrl(item.postUrl) ? (
                          <p className="text-xs text-slate-500 flex items-center gap-1 min-w-0">
                            <span className="shrink-0">原帖：</span>
                            <a
                              href={sanitizeHttpUrl(item.postUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid={`post-link-${item.id}`}
                              className="inline-flex items-center gap-1 min-w-0 text-slate-600 hover:text-[#D93829] hover:underline underline-offset-2 transition-colors"
                            >
                              <span className="truncate">{item.postExcerpt}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 truncate">
                            原帖：{item.postExcerpt}
                          </p>
                        )}

                        {item.status === 'error' && item.errorMessage && (
                          <p className="text-xs text-[#D93829] font-medium">
                            错误：{item.errorMessage}
                          </p>
                        )}

                        {item.decision && (
                          <div className="pt-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                              <span>
                                不友善概率{' '}
                                <strong
                                  className={
                                    item.decision.isUnfriendlyProb >= policy.unfriendlyThreshold
                                      ? 'text-[#D93829]'
                                      : 'text-emerald-700'
                                  }
                                >
                                  {probPct?.toFixed(1)}%
                                </strong>
                              </span>
                              <span aria-hidden="true" className="text-slate-300">|</span>
                              <span className="font-sans">
                                判定：{CATEGORY_META[item.decision.category].label}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">|</span>
                              <span>
                                敌意 {item.decision.hostilityScore.toFixed(2)} / 3.00
                              </span>
                              <span aria-hidden="true" className="text-slate-300">|</span>
                              <span className="text-slate-500">
                                {item.decision.latencyMs}ms · {item.decision.outputTokens} 输出 Token
                              </span>
                            </div>

                            <div className="relative h-1.5 max-w-md bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-200 ${
                                  item.decision.isUnfriendlyProb >= policy.unfriendlyThreshold
                                    ? 'bg-[#D93829]'
                                    : 'bg-emerald-600'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(2, probPct ?? 0))}%` }}
                              />
                              <div
                                title={`当前共享阈值 ${thresholdPct}%`}
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                                style={{ left: `${thresholdPct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 lg:pl-0">
                      {!isCleaned && (
                        <button
                          type="button"
                          onClick={() => onScanOne(item.id)}
                          disabled={isBatchScanning}
                          aria-label={`检测 ${platMeta.label} @${item.authorName} 的评论`}
                          className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {item.decision ? '重新检测' : '检测此条'}
                        </button>
                      )}

                      {!isCleaned && (
                        <button
                          type="button"
                          onClick={() => handleEnforceSingle(item.id)}
                          aria-label={`${
                            item.platform === 'x'
                              ? '隐藏回复'
                              : item.platform === 'threads'
                                ? '对所有人隐藏'
                                : item.platform === 'jike'
                                  ? '折叠并设为不再通知'
                                  : '删除'
                          } ${platMeta.label} @${item.authorName} 的评论`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#D93829] bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {item.platform === 'x' || item.platform === 'threads' ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : item.platform === 'jike' ? (
                            <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {item.platform === 'x'
                            ? '隐藏回复 (Hide)'
                            : item.platform === 'threads'
                              ? '对所有人隐藏'
                              : item.platform === 'jike'
                                ? '折叠 + 不再通知'
                                : '删除'}
                        </button>
                      )}

                      {(isCleaned || item.status === 'dry_run_flagged') && (
                        <button
                          type="button"
                          onClick={() => onRestoreComment(item.id)}
                          aria-label={`恢复 ${platMeta.label} @${item.authorName} 的评论`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          标记误判并恢复
                        </button>
                      )}

                      {item.decision && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          aria-expanded={isExpanded}
                          aria-label={`展开 @${item.authorName} 的概率详情`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          概率明细
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && item.decision && (
                    <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
                          多分类概率分布（choice · 置信度 {(item.decision.categoryConfidence * 100).toFixed(1)}%）
                        </h3>
                        <dl className="space-y-1.5">
                          {Object.entries(item.decision.categoryProbabilities)
                            .sort(([, a], [, b]) => b - a)
                            .map(([key, prob]) => {
                              const meta =
                                CATEGORY_META[key as keyof typeof CATEGORY_META];
                              return (
                                <div key={key} className="flex items-center gap-3 text-xs">
                                  <dt className="w-36 text-slate-600 truncate">
                                    {meta ? meta.label : key}
                                  </dt>
                                  <dd className="flex-1 flex items-center gap-2">
                                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          key === 'friendly' ? 'bg-emerald-600' : 'bg-slate-700'
                                        }`}
                                        style={{ width: `${Math.round(prob * 100)}%` }}
                                      />
                                    </div>
                                    <span className="w-12 text-right font-mono tabular-nums text-slate-700">
                                      {(prob * 100).toFixed(1)}%
                                    </span>
                                  </dd>
                                </div>
                              );
                            })}
                        </dl>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
                          敌意等级量表（score · 期望值 {item.decision.hostilityScore.toFixed(2)} / 3.00）
                        </h3>
                        <dl className="space-y-1.5">
                          {Object.entries(item.decision.hostilityProbabilities)
                            .sort(([a], [b]) => Number(a) - Number(b))
                            .map(([idx, prob]) => (
                              <div key={idx} className="flex items-center gap-3 text-xs">
                                <dt className="w-40 text-slate-600 truncate">
                                  {idx} 级 · {(item.decision?.hostilityLegend[idx] || '').split('：')[0]}
                                </dt>
                                <dd className="flex-1 flex items-center gap-2">
                                  <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-[#D93829] rounded-full"
                                      style={{ width: `${Math.round(prob * 100)}%` }}
                                    />
                                  </div>
                                  <span className="w-12 text-right font-mono tabular-nums text-slate-700">
                                    {(prob * 100).toFixed(1)}%
                                  </span>
                                </dd>
                              </div>
                            ))}
                        </dl>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {visibleComments.length > 0 && (
          <div
            data-testid="queue-pagination"
            className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-xs text-slate-600 font-mono tabular-nums" data-testid="queue-page-summary">
              第 {safeQueuePage} / {totalPages} 页 · 共 {visibleComments.length} 条
            </p>
            <div className="flex items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span>每页</span>
                <select
                  aria-label="每页显示条数"
                  value={queuePageSize}
                  onChange={(e) => {
                    setQueuePageSize(Number(e.target.value) || 10);
                    setQueuePage(1);
                  }}
                  className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                >
                  <option value={10}>10 条</option>
                  <option value={20}>20 条</option>
                  <option value={50}>50 条</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setQueuePage(Math.max(1, safeQueuePage - 1))}
                disabled={safeQueuePage <= 1}
                className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-45 rounded-md transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                上一页
              </button>
              <button
                type="button"
                onClick={() => setQueuePage(Math.min(totalPages, safeQueuePage + 1))}
                disabled={safeQueuePage >= totalPages}
                className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-45 rounded-md transition-colors whitespace-nowrap"
              >
                下一页
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Friendly Comment Double-Confirmation Modal */}
      {friendlyConfirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="friendly-confirm-title"
          data-testid="friendly-confirm-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFriendlyConfirmState(null);
          }}
        >
          <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 id="friendly-confirm-title" className="text-base font-semibold text-slate-900">
                    选中项包含友善评论，确认继续处理？
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    你选中的 {friendlyConfirmState.allIds.length} 条评论中，有{' '}
                    <strong className="text-amber-700">{friendlyConfirmState.friendlyItems.length}</strong>{' '}
                    条已判定为友善或白名单评论。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFriendlyConfirmState(null)}
                aria-label="关闭弹窗"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-3">
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-slate-50/70 max-h-48 overflow-y-auto">
                {friendlyConfirmState.friendlyItems.slice(0, 4).map((item) => (
                  <li key={item.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <span className={PLATFORM_TEXT_CLASS[item.platform]}>
                        {PLATFORM_META[item.platform].label}
                      </span>
                      <span>·</span>
                      <span className="font-medium text-slate-800">@{item.authorName}</span>
                      <span>·</span>
                      <span className="text-emerald-700 font-medium">
                        {STATUS_DISPLAY[item.status].label}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700 line-clamp-2">{item.text}</p>
                  </li>
                ))}
              </ul>
              {friendlyConfirmState.friendlyItems.length > 4 && (
                <p className="text-xs text-slate-500">
                  以及另外 {friendlyConfirmState.friendlyItems.length - 4} 条友善评论。
                </p>
              )}
              {friendlyConfirmState.allIds.length > BATCH_CLEAN_CHUNK_SIZE && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  提示：本次超过 {BATCH_CLEAN_CHUNK_SIZE} 条，确认后将按每批 {BATCH_CLEAN_CHUNK_SIZE} 条、间隔{' '}
                  {Math.round(BATCH_CLEAN_DELAY_MS / 1000)} 秒分批处理。
                </p>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFriendlyConfirmState(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                取消
              </button>
              {friendlyConfirmState.unfriendlyIds.length > 0 && (
                <button
                  type="button"
                  data-testid="confirm-unfriendly-only-btn"
                  onClick={() => {
                    const targets = friendlyConfirmState.unfriendlyIds;
                    setFriendlyConfirmState(null);
                    void executeBatchEnforce(targets);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  仅处理不友善 ({friendlyConfirmState.unfriendlyIds.length})
                </button>
              )}
              <button
                type="button"
                data-testid="confirm-all-btn"
                onClick={() => {
                  const targets = friendlyConfirmState.allIds;
                  setFriendlyConfirmState(null);
                  void executeBatchEnforce(targets);
                }}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#D93829] hover:bg-[#B92B1E] rounded-lg transition-colors"
              >
                仍要全部处理 ({friendlyConfirmState.allIds.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
