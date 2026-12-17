import { useMemo, useState } from 'react';
import { Check, Compass, Copy, Download, FolderOpen } from 'lucide-react';
import { buildExtensionFiles } from '../lib/extensionBuilder';
import { CwsLaunchKitPanel } from './CwsLaunchKitPanel';
import { EXTENSION_ZIP_FILENAME } from '../lib/clientExtensionZip';
import {
  PLATFORM_META,
  PLATFORM_ORDER,
  type GuardPolicyConfig,
  type WeiboCommentItem,
} from '../lib/types';

interface ExtensionStudioViewProps {
  policy: GuardPolicyConfig;
  comments: WeiboCommentItem[];
  zipBlobUrl: string | null;
  isDownloading: boolean;
  downloadError: string | null;
  onDownloadZip: () => void | Promise<void>;
  onOpenOnboarding: () => void;
}

export function ExtensionStudioView({
  policy,
  comments,
  zipBlobUrl,
  isDownloading,
  downloadError,
  onDownloadZip,
  onOpenOnboarding,
}: ExtensionStudioViewProps) {
  const files = useMemo(() => buildExtensionFiles(policy), [policy]);
  const [selectedPath, setSelectedPath] = useState<string>('manifest.json');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const scanned = comments.filter((c) => c.status !== 'pending' && c.status !== 'scanning').length;
  const cleaned = comments.filter(
    (c) => c.status === 'deleted' || c.status === 'hidden' || c.status === 'collapsed',
  ).length;
  const flagged = comments.filter((c) => c.status === 'dry_run_flagged').length;
  const recentLogs = comments
    .filter((c) => c.status !== 'pending' && c.status !== 'scanning')
    .slice(0, 3);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard may be unavailable in restricted headless environments
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Export Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex items-start gap-4 max-w-2xl">
          <img
            src="/icons/icon128.png"
            alt="喷子杀手插件图标"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-xl shrink-0 mt-0.5"
          />
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">
              下载喷子杀手（Troller Breaker）Chrome 插件（v1.1 · 本地自填密钥）
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              支持 <strong>微博（自动删评）</strong>、<strong>X（隐藏回复）</strong>、<strong>即刻（折叠 + 不再通知）</strong> 和 <strong>Threads（对所有人隐藏）</strong>，可自由切换清理模式或标记模式；内置 Gemini / OpenAI / Jev 模型并支持中转站、中英文界面、潜在喷子列表。安装包不含任何内置密钥。
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
              <span className="font-sans text-emerald-700 font-medium">零内置密钥 · 本地保存</span>
              <span aria-hidden="true">|</span>
              <span>触发阈值 ≥ {(policy.unfriendlyThreshold * 100).toFixed(0)}%</span>
              <span aria-hidden="true">|</span>
              <span>每 {policy.pollIntervalMinutes} 分钟检查</span>
              <span aria-hidden="true">|</span>
              <span className="font-sans">
                {policy.autoWhitelistSelf !== false ? '自动跳过本人账号' : '未跳过本人账号'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
          {zipBlobUrl && !isDownloading ? (
            <a
              href={zipBlobUrl}
              download={EXTENSION_ZIP_FILENAME}
              data-testid="studio-download-btn"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              打包下载 (.zip)
            </a>
          ) : (
            <button
              type="button"
              data-testid="studio-download-btn"
              onClick={onDownloadZip}
              disabled={isDownloading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {isDownloading ? '正在生成压缩包…' : '打包下载 (.zip)'}
            </button>
          )}
          <button
            type="button"
            data-testid="preview-onboarding-btn"
            onClick={onOpenOnboarding}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-[#D93829]" aria-hidden="true" />
            预览首次安装引导
          </button>
          {downloadError && (
            <p role="alert" className="text-xs text-[#D93829] font-medium">
              {downloadError}
            </p>
          )}
        </div>
      </section>

      {/* Multi-Platform Guarantees */}
      <section className="grid grid-cols-1 md:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">多模型支持 + 自定义地址</h3>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            支持 Gemini Decision（优先 Decision 2，限额满自动降级至 Decision 1）、OpenAI Decisions API 与 Jev，默认填好官方地址，也可改成自己的中转站或本地代理。
          </p>
        </div>
        <div className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">中英文界面 + 潜在喷子列表</h3>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            默认跟随浏览器语言，设置里可随时切换中英文；同一账号恶意评论超过 3 次自动收录，并自动排除本人与白名单。
          </p>
        </div>
        <div className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">零内置密钥 · 隐私安全</h3>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            安装包中所有 <span className="font-mono text-slate-700">apiKey</span> 均为空，你的密钥和评论记录仅保存在本地浏览器，不经过任何第三方服务器。
          </p>
        </div>
      </section>

      {/* 2-Column Split: Install Steps + Popup Preview | Extension Source Browser */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 flex flex-col gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900">
              4 步上手安装（v1.1）
            </h3>
            <ol className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-900 pt-0.5 tabular-nums">
                  01.
                </span>
                <span>
                  点击上方 <strong>打包下载 (.zip)</strong> 并解压；如为覆盖升级，在 <span className="font-mono text-xs text-slate-900">chrome://extensions</span> 点一下刷新即可。
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-900 pt-0.5 tabular-nums">
                  02.
                </span>
                <span>
                  点击浏览器右上角插件图标 → <strong>设置</strong>，选好模型（Gemini / OpenAI / Jev），填上你的 API Key 并保存。
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-900 pt-0.5 tabular-nums">
                  03.
                </span>
                <span>
                  在 Chrome 登录需要监测的平台（<span className="font-mono text-xs text-slate-900">weibo.com</span> / <span className="font-mono text-xs text-slate-900">x.com</span> / <span className="font-mono text-xs text-slate-900">web.okjike.com</span> / <span className="font-mono text-xs text-slate-900">threads.com</span>），刷新一次页面即可生效。
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-slate-900 pt-0.5 tabular-nums">
                  04.
                </span>
                <span>
                  在插件 <strong>评论队列</strong> 中查看并批量处理新评论，高频恶意账号会自动汇总到 <strong>潜在喷子列表</strong>。
                </span>
              </li>
            </ol>
          </section>

          {/* Chrome Toolbar Popup Preview */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex-1">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Chrome 工具栏弹窗效果预览
              </h3>
              <span className="text-xs font-mono text-slate-500">popup.html · 380px</span>
            </div>

            <div className="mx-auto max-w-[360px] border border-slate-200 rounded-xl bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/icons/icon48.png"
                    alt="喷子杀手图标"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg shrink-0"
                  />
                  <div>
                    <div className="text-sm font-bold text-slate-900">喷子杀手</div>
                    <div className="text-[11px] text-slate-500">
                      触发阈值 ≥{(policy.unfriendlyThreshold * 100).toFixed(0)}% · 每 {policy.pollIntervalMinutes} 分钟检查
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-emerald-700">
                  {policy.enabled ? '自动监测中' : '已暂停'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-center">
                {PLATFORM_ORDER.map((id) => {
                  const cfg = policy.platforms[id];
                  const modeLabel = !cfg.enabled
                    ? '已关闭'
                    : cfg.mode === 'spare'
                      ? '标记模式'
                      : '清理模式';
                  return (
                    <div
                      key={id}
                      className={`border rounded-md py-1.5 px-1 truncate ${
                        cfg.enabled
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-100 border-slate-200 text-slate-400'
                      }`}
                    >
                      {PLATFORM_META[id].label} · {modeLabel}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 text-left">
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">已检测</div>
                  <div className="text-base font-bold text-slate-900 tabular-nums">{scanned}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">已处理</div>
                  <div className="text-base font-bold text-[#D93829] tabular-nums">{cleaned}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[11px] text-slate-500">已标记</div>
                  <div className="text-base font-bold text-amber-700 tabular-nums">{flagged}</div>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 text-[10px] text-slate-700 font-medium text-center">
                <div className="bg-white border border-slate-200 rounded-md py-1.5">评论队列</div>
                <div className="bg-white border border-slate-200 rounded-md py-1.5">潜在喷子</div>
                <div className="bg-white border border-slate-200 rounded-md py-1.5">单条测试</div>
                <div className="bg-white border border-slate-200 rounded-md py-1.5">处理记录</div>
                <div className="bg-white border border-slate-200 rounded-md py-1.5">设置</div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">最近记录</div>
                {recentLogs.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-500">
                    暂无记录，运行检测后会显示在这里。
                  </div>
                ) : (
                  recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-white border border-slate-200 rounded-lg p-2.5 text-[11px]"
                    >
                      <div className="text-slate-500">
                        <span
                          className={
                            log.status === 'deleted' ||
                            log.status === 'hidden' ||
                            log.status === 'collapsed'
                              ? 'text-[#D93829] font-semibold'
                              : log.status === 'dry_run_flagged'
                                ? 'text-amber-700 font-semibold'
                                : 'text-emerald-700 font-semibold'
                          }
                        >
                          {log.status === 'deleted'
                            ? '已删除'
                            : log.status === 'hidden'
                              ? log.platform === 'threads'
                                ? '已对所有人隐藏'
                                : '已隐藏'
                              : log.status === 'collapsed'
                                ? '已折叠'
                                : log.status === 'dry_run_flagged'
                                  ? '已标记'
                                  : '已保留'}
                        </span>
                        {' · '}
                        {PLATFORM_META[log.platform].label}
                        {' · @'}
                        {log.authorName}
                      </div>
                      <div className="text-slate-800 truncate mt-0.5">{log.text}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Complete Extension Source Code Inspector */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpen className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                插件完整源码检查（{files.length} 个源码文件 + 3 个 PNG 图标）
              </h3>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  已复制
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  复制当前文件
                </>
              )}
            </button>
          </div>

          <div
            role="tablist"
            aria-label="选择 Chrome 插件源码文件"
            className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center gap-1.5"
          >
            {files.map((file) => (
              <button
                key={file.path}
                type="button"
                role="tab"
                aria-selected={activeFile.path === file.path}
                onClick={() => setSelectedPath(file.path)}
                className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeFile.path === file.path
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {file.path}
              </button>
            ))}
          </div>

          <div className="px-5 py-2.5 bg-slate-50/40 border-b border-slate-100 text-xs text-slate-500">
            {activeFile.description}
          </div>

          <div className="flex-1 bg-[#0F172A] text-slate-100 overflow-auto max-h-[680px]">
            <pre className="p-5 text-xs leading-relaxed font-mono whitespace-pre-wrap break-words">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </section>
      </div>

      {/* Chrome Web Store Public Listing Kit */}
      <CwsLaunchKitPanel policy={policy} />
    </div>
  );
}
