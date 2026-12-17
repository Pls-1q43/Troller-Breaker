import { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Package } from 'lucide-react';
import {
  CWS_LAUNCH_KIT,
  CWS_SUBMISSION_KIT_ZIP_FILENAME,
  buildCwsSubmissionKitZipBlob,
  getCwsStoreIconBlob,
  renderCwsPromoTileBlob,
  renderCwsScreenshotBlob,
  type CwsAssetLocale,
} from '../lib/cwsLaunchKit';
import type { GuardPolicyConfig } from '../lib/types';

type KitTab = 'listing' | 'permissions' | 'privacy' | 'actions' | 'assets';

const TABS: { id: KitTab; label: string }[] = [
  { id: 'listing', label: '商店文案（中 / 英）' },
  { id: 'permissions', label: '权限与审核指引' },
  { id: 'privacy', label: '隐私政策文档' },
  { id: 'actions', label: 'GitHub Actions 自动发版' },
  { id: 'assets', label: '宣传图与截图导出' },
];

interface CwsLaunchKitPanelProps {
  policy?: GuardPolicyConfig;
}

export function CwsLaunchKitPanel({ policy }: CwsLaunchKitPanelProps) {
  const [activeTab, setActiveTab] = useState<KitTab>('listing');
  const [assetLocale, setAssetLocale] = useState<CwsAssetLocale>('en');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingAsset, setDownloadingAsset] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard may be unavailable in restricted environments
    }
  }

  function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleDownloadFullKit() {
    setDownloadingAsset('full_kit');
    setAssetError(null);
    try {
      const blob = await buildCwsSubmissionKitZipBlob(policy);
      triggerBlobDownload(blob, CWS_SUBMISSION_KIT_ZIP_FILENAME);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : '打包 CWS 提交材料失败');
    } finally {
      setDownloadingAsset(null);
    }
  }

  async function handleDownloadPromo(
    variant: 'small_440x280' | 'marquee_1400x560',
    locale: CwsAssetLocale = assetLocale,
  ) {
    setDownloadingAsset(`${variant}_${locale}`);
    setAssetError(null);
    try {
      const blob = await renderCwsPromoTileBlob(variant, locale);
      const filename =
        variant === 'small_440x280'
          ? `troller-breaker-promo-${locale}-440x280.png`
          : `troller-breaker-marquee-${locale}-1400x560.png`;
      triggerBlobDownload(blob, filename);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : '生成宣传图失败');
    } finally {
      setDownloadingAsset(null);
    }
  }

  async function handleDownloadScreenshot(
    variant: 'queue_1280x800' | 'settings_1280x800',
    locale: CwsAssetLocale = assetLocale,
  ) {
    setDownloadingAsset(`${variant}_${locale}`);
    setAssetError(null);
    try {
      const blob = await renderCwsScreenshotBlob(variant, locale);
      const filename =
        variant === 'queue_1280x800'
          ? `troller-breaker-screenshot-1-queue-${locale}-1280x800.png`
          : `troller-breaker-screenshot-2-settings-${locale}-1280x800.png`;
      triggerBlobDownload(blob, filename);
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : '生成截图失败');
    } finally {
      setDownloadingAsset(null);
    }
  }

  function handleDownloadStoreIcon() {
    setDownloadingAsset('icon_128');
    setAssetError(null);
    try {
      const blob = getCwsStoreIconBlob();
      triggerBlobDownload(blob, 'troller-breaker-store-icon-128x128.png');
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : '导出图标失败');
    } finally {
      setDownloadingAsset(null);
    }
  }

  function CopyBtn({ id, text, label = '复制' }: { id: string; text: string; label?: string }) {
    const isCopied = copiedId === id;
    return (
      <button
        type="button"
        onClick={() => copyText(id, text)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap shrink-0"
      >
        {isCopied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            已复制
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            {label}
          </>
        )}
      </button>
    );
  }

  return (
    <section
      data-testid="cws-launch-kit"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900">
            Chrome Web Store 公开上架材料包（v1.1.0 · 仅本地下载，不上传 GitHub）
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            所有 CWS 提交文档、审核指引、宣传图与 1280×800 截图均在浏览器本地实时打包生成，不会写入 GitHub 仓库。点击右侧按钮可一键下载完整提交包。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="download-cws-full-kit"
            onClick={handleDownloadFullKit}
            disabled={downloadingAsset === 'full_kit'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            {downloadingAsset === 'full_kit'
              ? '正在打包全部 CWS 材料…'
              : '一键打包下载全部 CWS 首次提交材料 (.zip)'}
          </button>
          <a
            href="/site/"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="preview-official-site"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            预览中英文官网
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <a
            href="https://chrome.google.com/webstore/devconsole"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            打开 Developer Dashboard
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* 4-Step Compact Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-b border-slate-200 bg-slate-50/60 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {CWS_LAUNCH_KIT.firstTimeSteps.map((item) => (
          <div key={item.step} className="p-4 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#D93829] tabular-nums">
                {item.step}
              </span>
              <span className="text-xs font-semibold text-slate-900">{item.title}</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>

      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Chrome Web Store 上架材料分类"
        className="px-6 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1.5"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-testid={`cws-tab-${tab.id}`}
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-6">
        {assetError && (
          <p role="alert" className="mb-4 text-xs font-medium text-[#D93829]">
            {assetError}
          </p>
        )}

        {activeTab === 'listing' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border border-slate-200 rounded-lg p-4 bg-slate-50/60">
              <div className="space-y-1">
                <span className="text-slate-500">Visibility（可见性）</span>
                <div className="font-semibold text-slate-900">Public（公开上架 · v1.1.0）</div>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Category（分类）</span>
                <div className="font-semibold text-slate-900">{CWS_LAUNCH_KIT.listing.category}</div>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Homepage URL</span>
                <div className="font-mono text-slate-900">{CWS_LAUNCH_KIT.listing.homepageUrl}</div>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Support URL</span>
                <div className="font-mono text-slate-900">{CWS_LAUNCH_KIT.listing.supportUrl}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Chinese Listing */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">简体中文（zh_CN）</h4>
                  <CopyBtn
                    id="listing-zh-desc"
                    text={CWS_LAUNCH_KIT.listing.zh.description}
                    label="复制中文详细描述"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    名称（{CWS_LAUNCH_KIT.listing.zh.name.length} / 75 字符）
                  </div>
                  <div className="text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    {CWS_LAUNCH_KIT.listing.zh.name}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    简短简介（{CWS_LAUNCH_KIT.listing.zh.summary.length} / 132 字符）
                  </div>
                  <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                    {CWS_LAUNCH_KIT.listing.zh.summary}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">详细描述（Detailed Description）</div>
                  <pre className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-wrap font-sans leading-relaxed max-h-64 overflow-y-auto">
                    {CWS_LAUNCH_KIT.listing.zh.description}
                  </pre>
                </div>
              </div>

              {/* English Listing */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">English（en）</h4>
                  <CopyBtn
                    id="listing-en-desc"
                    text={CWS_LAUNCH_KIT.listing.en.description}
                    label="复制英文详细描述"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Name ({CWS_LAUNCH_KIT.listing.en.name.length} / 75 chars)
                  </div>
                  <div className="text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    {CWS_LAUNCH_KIT.listing.en.name}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Summary ({CWS_LAUNCH_KIT.listing.en.summary.length} / 132 chars)
                  </div>
                  <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                    {CWS_LAUNCH_KIT.listing.en.summary}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">Detailed Description</div>
                  <pre className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-wrap font-sans leading-relaxed max-h-64 overflow-y-auto">
                    {CWS_LAUNCH_KIT.listing.en.description}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'permissions' && (
          <div className="space-y-5">
            <div className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900">
                  Single Purpose Description（单一用途声明，直接粘贴）
                </h4>
                <CopyBtn id="single-purpose" text={CWS_LAUNCH_KIT.singlePurpose} />
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{CWS_LAUNCH_KIT.singlePurpose}</p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900">
                  Remote Code Declaration（是否使用远程代码 → 选 No）
                </h4>
                <CopyBtn id="remote-code" text={CWS_LAUNCH_KIT.remoteCodeDeclaration} />
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {CWS_LAUNCH_KIT.remoteCodeDeclaration}
              </p>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900">
                  Instructions for Reviewers（供 Chrome Web Store 审核员的测试指引）
                </h4>
                <CopyBtn id="reviewer-notes" text={CWS_LAUNCH_KIT.reviewerNotes} />
              </div>
              <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                {CWS_LAUNCH_KIT.reviewerNotes}
              </pre>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-900">
                逐项权限审核理由（Privacy Practices → Permission Justifications）
              </div>
              <div className="divide-y divide-slate-200">
                {CWS_LAUNCH_KIT.permissions.map((perm) => (
                  <div
                    key={perm.permission}
                    className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {perm.permission}
                        </span>
                        <span className="text-[11px] text-slate-500">· {perm.scope}</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{perm.justification}</p>
                    </div>
                    <CopyBtn id={`perm-${perm.permission}`} text={perm.justification} />
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900">Data Usage 勾选建议</h4>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4 leading-relaxed">
                {CWS_LAUNCH_KIT.dataUsageChecklist.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'privacy' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                仓库已内置静态隐私页 <span className="font-mono text-slate-900">docs/privacy.html</span>，推送至 GitHub 后在 <strong>Settings → Pages</strong> 选择 <span className="font-mono text-slate-900">main / /docs</span> 即可直接免费托管（访问地址 <span className="font-mono text-slate-900">https://&lt;用户名&gt;.github.io/&lt;仓库名&gt;/privacy.html</span>）；也可以复制下方 Markdown 发布到个人博客。
              </p>
              <CopyBtn
                id="privacy-md"
                text={CWS_LAUNCH_KIT.privacyPolicyMarkdown}
                label="复制完整隐私政策 (Markdown)"
              />
            </div>
            <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed rounded-xl overflow-x-auto max-h-[380px]">
              {CWS_LAUNCH_KIT.privacyPolicyMarkdown}
            </pre>
          </div>
        )}

        {activeTab === 'actions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-600">
                已写入 <span className="font-mono text-slate-900">.github/workflows/cws-publish.yml</span>。首次审核通过并在 GitHub Secrets 配置好 <span className="font-mono text-slate-900">CWS_EXTENSION_ID / CWS_PUBLISHER_ID / CWS_CLIENT_ID / CWS_CLIENT_SECRET / CWS_REFRESH_TOKEN</span> 后，推送 <span className="font-mono text-slate-900">git tag v1.1.0</span> 即可自动上传并发布。
              </p>
              <CopyBtn
                id="actions-yml"
                text={CWS_LAUNCH_KIT.githubActionsYaml}
                label="复制 Workflow YAML"
              />
            </div>
            <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed rounded-xl overflow-x-auto max-h-[380px]">
              {CWS_LAUNCH_KIT.githubActionsYaml}
            </pre>
          </div>
        )}

        {activeTab === 'assets' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Chrome Web Store 公开上架需提供 <strong>128×128 商店图标</strong>、<strong>440×280 小型宣传图</strong> 与至少 1 张 <strong>1280×800 截图</strong>。顶部一键打包 ZIP 已同时包含 <strong>英文版 (assets/en/)</strong> 与 <strong>中文版 (assets/zh/)</strong> 全套图片，也可在下方切换语言单独导出。
              </p>
              <div
                role="group"
                aria-label="选择导出素材语言"
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0 self-start sm:self-auto"
              >
                <button
                  type="button"
                  data-testid="cws-asset-locale-en"
                  onClick={() => setAssetLocale('en')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    assetLocale === 'en'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English（英文版 · 推荐）
                </button>
                <button
                  type="button"
                  data-testid="cws-asset-locale-zh"
                  onClick={() => setAssetLocale('zh')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    assetLocale === 'zh'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  简体中文版
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">商店图标 (128×128)</div>
                  <p className="text-xs text-slate-500">PNG · 通用图标 · 必填</p>
                </div>
                <button
                  type="button"
                  data-testid="download-cws-icon-128"
                  onClick={handleDownloadStoreIcon}
                  disabled={downloadingAsset === 'icon_128'}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  导出 128×128 PNG
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    小型宣传图 (440×280 · {assetLocale === 'en' ? 'EN' : '中文'})
                  </div>
                  <p className="text-xs text-slate-500">Small Promo Tile · PNG · 公开上架必填</p>
                </div>
                <button
                  type="button"
                  data-testid="download-cws-promo-440"
                  onClick={() => handleDownloadPromo('small_440x280', assetLocale)}
                  disabled={downloadingAsset === `small_440x280_${assetLocale}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#D93829] hover:bg-[#B92B1E] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  导出 {assetLocale === 'en' ? '英文' : '中文'} 440×280 PNG
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    大横幅图 (1400×560 · {assetLocale === 'en' ? 'EN' : '中文'})
                  </div>
                  <p className="text-xs text-slate-500">Marquee Promo Tile · PNG · 精选推荐</p>
                </div>
                <button
                  type="button"
                  data-testid="download-cws-marquee-1400"
                  onClick={() => handleDownloadPromo('marquee_1400x560', assetLocale)}
                  disabled={downloadingAsset === `marquee_1400x560_${assetLocale}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  导出 {assetLocale === 'en' ? '英文' : '中文'} 1400×560 PNG
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    插件截图 1 (1280×800 · {assetLocale === 'en' ? 'EN' : '中文'})
                  </div>
                  <p className="text-xs text-slate-500">
                    {assetLocale === 'en'
                      ? 'Unified Reply Queue & AI Scoring · PNG · Required'
                      : '四平台评论队列与 AI 判定 · PNG · 必填'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="download-cws-shot-queue"
                  onClick={() => handleDownloadScreenshot('queue_1280x800', assetLocale)}
                  disabled={downloadingAsset === `queue_1280x800_${assetLocale}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  导出{assetLocale === 'en' ? '英文' : '中文'}队列截图
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    插件截图 2 (1280×800 · {assetLocale === 'en' ? 'EN' : '中文'})
                  </div>
                  <p className="text-xs text-slate-500">
                    {assetLocale === 'en'
                      ? 'Per-Platform Modes & BYOK Engine · PNG · Recommended'
                      : '独立平台策略与 BYOK 多模型 · PNG · 推荐'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="download-cws-shot-settings"
                  onClick={() => handleDownloadScreenshot('settings_1280x800', assetLocale)}
                  disabled={downloadingAsset === `settings_1280x800_${assetLocale}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  导出{assetLocale === 'en' ? '英文' : '中文'}设置截图
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
