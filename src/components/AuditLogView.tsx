import { useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import {
  CATEGORY_META,
  PLATFORM_META,
  type PlatformId,
  type WeiboCommentItem,
} from '../lib/types';
import { buildAuditCsv, formatTimeShort } from '../lib/policy';

interface AuditLogViewProps {
  comments: WeiboCommentItem[];
  onClearEvaluated: () => void;
}

const STATUS_TEXT: Record<string, { label: string; cls: string }> = {
  deleted: { label: '已删除', cls: 'text-[#D93829] font-semibold' },
  hidden: { label: '已隐藏回复', cls: 'text-[#D93829] font-semibold' },
  collapsed: { label: '已折叠 + 不再通知', cls: 'text-[#D93829] font-semibold' },
  dry_run_flagged: { label: '已标记', cls: 'text-amber-700 font-semibold' },
  kept: { label: '已保留', cls: 'text-emerald-700 font-semibold' },
  whitelisted: { label: '白名单跳过', cls: 'text-slate-600' },
  restored: { label: '已恢复', cls: 'text-slate-700' },
  error: { label: '检测失败', cls: 'text-[#D93829]' },
};

const PLATFORM_CLS: Record<PlatformId, string> = {
  weibo: 'text-[#D93829] font-semibold',
  x: 'text-slate-900 font-semibold',
  jike: 'text-amber-700 font-semibold',
  threads: 'text-violet-700 font-semibold',
};

export function AuditLogView({ comments, onClearEvaluated }: AuditLogViewProps) {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'deleted' | 'hidden' | 'collapsed' | 'dry_run_flagged' | 'kept' | 'whitelisted'
  >('all');

  const evaluated = comments.filter(
    (c) => c.status !== 'pending' && c.status !== 'scanning',
  );

  const filtered = evaluated.filter((item) => {
    if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      item.authorName.toLowerCase().includes(q) ||
      item.text.toLowerCase().includes(q) ||
      item.id.includes(q)
    );
  });

  function handleExportCsv() {
    const csv = '\uFEFF' + buildAuditCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `troller-breaker-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="搜索处理日志"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索评论者或评论内容…"
              className="w-56 h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: '全部平台' },
                { id: 'weibo', label: '微博' },
                { id: 'x', label: 'X' },
                { id: 'jike', label: '即刻' },
                { id: 'threads', label: 'Threads' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPlatformFilter(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  platformFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: '全部状态' },
                { id: 'deleted', label: '已删除' },
                { id: 'hidden', label: '已隐藏' },
                { id: 'collapsed', label: '已折叠' },
                { id: 'dry_run_flagged', label: '已标记' },
                { id: 'kept', label: '已保留' },
                { id: 'whitelisted', label: '白名单' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            导出 CSV
          </button>
          <button
            type="button"
            onClick={onClearEvaluated}
            disabled={evaluated.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:text-[#D93829] hover:border-red-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            清空记录
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-700">暂无处理记录</p>
          <p className="mt-1 text-xs text-slate-500">
            在「评论队列」运行检测后，所有判定结果和处理动作都会记录在这里。
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-6 pr-4 whitespace-nowrap">时间</th>
                <th className="py-3 px-4 whitespace-nowrap">平台</th>
                <th className="py-3 px-4 whitespace-nowrap">评论者</th>
                <th className="py-3 px-4">评论内容</th>
                <th className="py-3 px-4 whitespace-nowrap">判定分类</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">不友善概率</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">敌意评分</th>
                <th className="py-3 pl-4 pr-6 text-right whitespace-nowrap">处理动作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map((item) => {
                const st =
                  item.platform === 'threads' && item.status === 'hidden'
                    ? { label: '已对所有人隐藏', cls: 'text-[#D93829] font-semibold' }
                    : (STATUS_TEXT[item.status] ?? {
                        label: item.status,
                        cls: 'text-slate-600',
                      });
                return (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pl-6 pr-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimeShort(item.decision?.evaluatedAt || item.createdAt)}
                    </td>
                    <td className={`py-3 px-4 text-xs whitespace-nowrap ${PLATFORM_CLS[item.platform]}`}>
                      {PLATFORM_META[item.platform].label}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      @{item.authorName}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md truncate">
                      {item.text}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {item.decision ? CATEGORY_META[item.decision.category].label : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.decision ? `${(item.decision.isUnfriendlyProb * 100).toFixed(1)}%` : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {item.decision ? `${item.decision.hostilityScore.toFixed(2)}` : '-'}
                    </td>
                    <td className={`py-3 pl-4 pr-6 text-right text-xs whitespace-nowrap ${st.cls}`}>
                      {st.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
