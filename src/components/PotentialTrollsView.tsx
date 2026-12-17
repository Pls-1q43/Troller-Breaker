import { useMemo, useState } from 'react';
import { Download, ExternalLink, Search, ShieldCheck, Trash2 } from 'lucide-react';
import {
  PLATFORM_META,
  type GuardPolicyConfig,
  type PlatformId,
  type PotentialTrollEntry,
  type WeiboCommentItem,
} from '../lib/types';
import {
  POTENTIAL_TROLL_MIN_EXCLUSIVE,
  buildPotentialTrollList,
  buildPotentialTrollsCsv,
  formatTimeShort,
} from '../lib/policy';

interface PotentialTrollsViewProps {
  comments: WeiboCommentItem[];
  policy: GuardPolicyConfig;
  onAddWhitelist: (identifier: string) => void;
  onDismissAuthorHistory: (platform: PlatformId, authorUid: string, authorName: string) => void;
}

const PLATFORM_CLS: Record<PlatformId, string> = {
  weibo: 'text-[#D93829] font-semibold',
  x: 'text-slate-900 font-semibold',
  jike: 'text-amber-700 font-semibold',
  threads: 'text-violet-700 font-semibold',
};

const SAMPLE_STATUS_LABEL = {
  deleted: '已删除',
  hidden: '已隐藏',
  collapsed: '已折叠',
  dry_run_flagged: '已标记',
} as const;

function buildProfileUrl(entry: PotentialTrollEntry): string | null {
  if (entry.platform === 'weibo' && entry.authorUid) {
    return `https://weibo.com/u/${encodeURIComponent(entry.authorUid)}`;
  }
  if (entry.platform === 'x' && entry.authorName) {
    return `https://x.com/${encodeURIComponent(entry.authorName.replace(/^@/, ''))}`;
  }
  if (entry.platform === 'jike' && entry.authorUid) {
    return `https://web.okjike.com/u/${encodeURIComponent(entry.authorUid)}`;
  }
  if (entry.platform === 'threads' && entry.authorName) {
    return `https://www.threads.com/@${encodeURIComponent(entry.authorName.replace(/^@/, ''))}`;
  }
  return null;
}

export function PotentialTrollsView({
  comments,
  policy,
  onAddWhitelist,
  onDismissAuthorHistory,
}: PotentialTrollsViewProps) {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');

  const allEntries = useMemo(
    () => buildPotentialTrollList(comments, policy, POTENTIAL_TROLL_MIN_EXCLUSIVE),
    [comments, policy],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (platformFilter !== 'all' && entry.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        entry.authorName.toLowerCase().includes(q) ||
        entry.authorUid.toLowerCase().includes(q) ||
        entry.recentSamples.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [allEntries, platformFilter, query]);

  const totalMaliciousHits = allEntries.reduce((acc, e) => acc + e.hitCount, 0);

  function handleExportCsv() {
    const csv = '\uFEFF' + buildPotentialTrollsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `potential-trolls-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section
        aria-label="潜在喷子统计"
        className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">潜在喷子账号</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#D93829] tabular-nums" data-testid="troll-count">
            {allEntries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            同一账号恶意评论超过 {POTENTIAL_TROLL_MIN_EXCLUSIVE} 次自动收录
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">累计恶意评论</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {totalMaliciousHits}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            包含自动清理与标记模式命中的全部记录
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">已自动排除</p>
          <p className="mt-1.5 text-sm font-semibold text-emerald-700">
            白名单（{policy.whitelistUsers.length}）与本人账号
          </p>
          <p className="mt-1 text-xs text-slate-500">
            加入白名单后会自动从这里移出
          </p>
        </div>
      </section>

      {/* Main Potential Trolls List Card */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="搜索潜在喷子昵称或 UID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索昵称、Handle 或 UID…"
                className="w-60 h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div
              role="tablist"
              aria-label="按平台筛选潜在喷子"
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
                  onClick={() => setPlatformFilter(tab.id)}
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
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            导出 CSV
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-700">暂无潜在喷子记录</p>
            <p className="mt-1 text-xs text-slate-500">
              同一账号（不含白名单和本人）累计被处理或标记超过 3 次时，会自动出现在这里。
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200" data-testid="troll-list">
            {filtered.map((entry) => {
              const platMeta = PLATFORM_META[entry.platform];
              const profileUrl = buildProfileUrl(entry);
              const whitelistTarget = entry.authorUid || entry.authorName;

              return (
                <li key={entry.key} className="p-6 space-y-3 hover:bg-slate-50/40 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className={PLATFORM_CLS[entry.platform]}>{platMeta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-sm font-semibold text-slate-900">@{entry.authorName}</span>
                        {entry.authorUid && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">ID: {entry.authorUid}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="text-[#D93829] font-semibold font-mono tabular-nums">
                          累计恶意 {entry.hitCount} 次
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                        <span className="font-sans">
                          删除 {entry.deletedCount} · 隐藏 {entry.hiddenCount} · 折叠 {entry.collapsedCount} · 标记 {entry.flaggedCount}
                        </span>
                        {entry.avgUnfriendlyProb !== null && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">|</span>
                            <span>平均不友善概率 {(entry.avgUnfriendlyProb * 100).toFixed(1)}%</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-300">|</span>
                        <span>最近触发 {formatTimeShort(entry.lastOffenseAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {profileUrl && (
                        <a
                          href={profileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          查看主页
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onAddWhitelist(whitelistTarget)}
                        aria-label={`将 @${entry.authorName} 加入白名单并移出潜在喷子列表`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        加入白名单并移出
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDismissAuthorHistory(entry.platform, entry.authorUid, entry.authorName)
                        }
                        aria-label={`清除 @${entry.authorName} 的恶意统计记录`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:text-[#D93829] hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        清空统计
                      </button>
                    </div>
                  </div>

                  {/* Recent Malicious Samples */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-lg divide-y divide-slate-200/70">
                    {entry.recentSamples.slice(0, 3).map((sample) => (
                      <div
                        key={sample.id}
                        className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <p className="text-slate-700 truncate">{sample.text}</p>
                        <div className="flex items-center gap-2 text-slate-500 font-mono tabular-nums shrink-0">
                          <span className="font-sans text-[#D93829] font-medium">
                            {entry.platform === 'threads' && sample.status === 'hidden'
                              ? '已对所有人隐藏'
                              : SAMPLE_STATUS_LABEL[sample.status]}
                          </span>
                          {sample.unfriendlyProb !== null && (
                            <span>{(sample.unfriendlyProb * 100).toFixed(0)}%</span>
                          )}
                          <span>{formatTimeShort(sample.time)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
