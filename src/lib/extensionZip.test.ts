import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildClientExtensionZipBlob,
  buildClientExtensionZipBytes,
  normalizeExtensionPolicy,
  parsePolicyPayload,
} from './clientExtensionZip';
import { buildExtensionZipBuffer } from './extensionZip';
import { generateShieldIconPng } from './pngIcon';

test('parsePolicyPayload safely handles objects, JSON strings, and invalid inputs', () => {
  assert.equal(parsePolicyPayload(undefined), undefined);
  assert.equal(parsePolicyPayload(''), undefined);
  assert.equal(parsePolicyPayload('{bad-json'), undefined);
  assert.equal(parsePolicyPayload('[1,2,3]'), undefined);

  const parsed = parsePolicyPayload('{"unfriendlyThreshold":0.82,"language":"en"}');
  assert.equal(parsed?.unfriendlyThreshold, 0.82);
  assert.equal(parsed?.language, 'en');

  const obj = { pollIntervalMinutes: 10 };
  assert.deepEqual(parsePolicyPayload(obj), obj);
});

test('buildExtensionZipBuffer builds a valid Chrome extension archive with icons and parsed policy', async () => {
  const parsed = parsePolicyPayload(
    JSON.stringify({
      language: 'en',
      unfriendlyThreshold: 0.85,
      platforms: {
        weibo: { enabled: true, mode: 'spare' },
        x: { enabled: false, mode: 'auto' },
        jike: { enabled: true, mode: 'auto' },
        threads: { enabled: true, mode: 'auto' },
      },
    }),
  );
  const normalized = normalizeExtensionPolicy(parsed);
  assert.equal(normalized.language, 'en');
  assert.equal(normalized.unfriendlyThreshold, 0.85);
  assert.equal(normalized.dryRun, true);
  assert.deepEqual(normalized.platforms.threads, { enabled: true, mode: 'auto' });

  const zipBuf = await buildExtensionZipBuffer(parsed);
  assert.ok(Buffer.isBuffer(zipBuf));
  assert.ok(zipBuf.length > 10_000);

  const loaded = await JSZip.loadAsync(zipBuf);
  assert.ok(loaded.file('manifest.json'), 'manifest.json missing from zip');
  assert.ok(loaded.file('background.js'), 'background.js missing from zip');
  assert.ok(loaded.file('icons/icon16.png'), 'icons/icon16.png missing from zip');
  assert.ok(loaded.file('icons/icon48.png'), 'icons/icon48.png missing from zip');
  assert.ok(loaded.file('icons/icon128.png'), 'icons/icon128.png missing from zip');

  const bgText = await loaded.file('background.js')!.async('string');
  assert.ok(bgText.includes('"language": "en"'));
  assert.ok(bgText.includes('"unfriendlyThreshold": 0.85'));
});

test('buildClientExtensionZipBytes and buildClientExtensionZipBlob package complete extension locally without server roundtrips', async () => {
  const policyPatch = {
    language: 'zh' as const,
    unfriendlyThreshold: 0.77,
    pollIntervalMinutes: 10,
  };
  const bytes = await buildClientExtensionZipBytes(policyPatch);
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.byteLength > 10_000);

  const loaded = await JSZip.loadAsync(bytes);
  const fileEntries = Object.values(loaded.files).filter((entry) => !entry.dir);
  assert.equal(fileEntries.length, 20, 'Expected 17 source files + 3 PNG icons in client ZIP');
  assert.ok(loaded.file('manifest.json'));
  assert.ok(loaded.file('_locales/zh_TW/messages.json'));
  assert.ok(loaded.file('_locales/vi/messages.json'));
  assert.ok(loaded.file('_locales/ja/messages.json'));
  assert.ok(loaded.file('_locales/ko/messages.json'));
  assert.ok(loaded.file('background.js'));
  assert.ok(loaded.file('icons/icon16.png'));
  assert.ok(loaded.file('icons/icon48.png'));
  assert.ok(loaded.file('icons/icon128.png'));

  // Verify bundled PNG icon matches the pre-rendered asset bytes
  const icon128 = await loaded.file('icons/icon128.png')!.async('uint8array');
  const expected128 = generateShieldIconPng(128);
  assert.deepEqual(Buffer.from(icon128), expected128);

  const bgText = await loaded.file('background.js')!.async('string');
  assert.ok(bgText.includes('"unfriendlyThreshold": 0.77'));
  assert.ok(bgText.includes('"pollIntervalMinutes": 10'));

  const manifestObj = JSON.parse(await loaded.file('manifest.json')!.async('string'));
  assert.equal(manifestObj.version, '1.1.4');

  const blob = await buildClientExtensionZipBlob(policyPatch);
  assert.equal(blob.type, 'application/zip');
  assert.ok(blob.size > 10_000);
});

test('CWS v1.1.4 launch kit documents, character limits, and bundled 128px icon are publish-ready', async () => {
  const {
    CWS_KIT_VERSION,
    CWS_LAUNCH_KIT,
    buildCwsPermissionsAndReviewerMarkdown,
    buildCwsStoreListingMarkdown,
    getCwsStoreIconBlob,
  } = await import('./cwsLaunchKit');

  assert.equal(CWS_KIT_VERSION, '1.1.4');
  assert.equal(CWS_LAUNCH_KIT.version, '1.1.4');
  assert.ok(CWS_LAUNCH_KIT.listing.zh.name.length <= 75);
  assert.ok(CWS_LAUNCH_KIT.listing.en.name.length <= 75);
  assert.ok(CWS_LAUNCH_KIT.listing.zh.summary.length <= 132);
  assert.ok(CWS_LAUNCH_KIT.listing.en.summary.length <= 132);

  const listingMd = buildCwsStoreListingMarkdown();
  assert.ok(listingMd.includes('v1.1.4'));
  assert.ok(listingMd.includes('Threads'));
  assert.ok(listingMd.includes('Hide for everyone'));
  assert.ok(listingMd.includes('assets/en/screenshot-1-queue-1280x800.png'));
  assert.ok(listingMd.includes('assets/zh/screenshot-1-queue-1280x800.png'));
  assert.ok(listingMd.includes('privacy.html'));
  assert.equal(listingMd.includes('3.4'), false);
  assert.equal(listingMd.includes('3.5'), false);

  const permMd = buildCwsPermissionsAndReviewerMarkdown();
  assert.ok(permMd.includes('initiatorDomains'));
  assert.ok(permMd.includes('threads.com'));
  assert.ok(permMd.includes('Instructions for Reviewers'));
  assert.equal(permMd.includes('3.4'), false);

  const iconBlob = getCwsStoreIconBlob();
  assert.equal(iconBlob.type, 'image/png');
  const iconBuf = Buffer.from(await iconBlob.arrayBuffer());
  assert.equal(iconBuf.readUInt32BE(16), 128);
  assert.equal(iconBuf.readUInt32BE(20), 128);

  const fs = await import('node:fs');
  const privacyHtml = fs.readFileSync('docs/privacy.html', 'utf8');
  assert.ok(privacyHtml.includes('Troller Breaker'));
  assert.ok(privacyHtml.includes('v1.1.4'));
  assert.ok(privacyHtml.includes('Threads'));
  assert.ok(privacyHtml.includes('threads.com'));
  assert.ok(privacyHtml.toLowerCase().includes('hide for everyone'));
  assert.ok(privacyHtml.includes('对所有人隐藏'));
  assert.ok(privacyHtml.includes('隱私政策（繁體中文）'));
  assert.ok(privacyHtml.includes('Chính sách quyền riêng tư (Tiếng Việt)'));
  assert.ok(privacyHtml.includes('プライバシーポリシー（日本語）'));
  assert.ok(privacyHtml.includes('개인정보처리방침 (한국어)'));
  assert.ok(privacyHtml.includes('Gemini Decision'));

  const indexHtml = fs.readFileSync('docs/index.html', 'utf8');
  assert.ok(indexHtml.includes('v1.1.4'));
  assert.ok(indexHtml.includes('Threads'));
  assert.ok(indexHtml.includes('Hide for everyone'));
  assert.ok(indexHtml.includes('对所有人隐藏'));
  assert.ok(indexHtml.includes('id="lang-select"'));
  assert.equal(indexHtml.includes('class="lang-switch"'), false);
  assert.ok(indexHtml.includes('<option value="zh">简体中文</option>'));
  assert.ok(indexHtml.includes('<option value="zh-TW">繁體中文</option>'));
  assert.ok(indexHtml.includes('<option value="en">English</option>'));
  assert.ok(indexHtml.includes('<option value="vi">Tiếng Việt</option>'));
  assert.ok(indexHtml.includes('<option value="ja">日本語</option>'));
  assert.ok(indexHtml.includes('<option value="ko">한국어</option>'));
  assert.ok(indexHtml.includes('評論區，'));
  assert.ok(indexHtml.includes('评论区，'));
  assert.ok(indexHtml.includes('留给好好说话的人。'));
  assert.ok(indexHtml.includes('帮你自动删除/隐藏'));
  assert.ok(indexHtml.includes('多平台独立策略'));
  assert.ok(indexHtml.includes('支持多种决策模型'));
  assert.ok(indexHtml.includes('Google Gemini Decision'));
  assert.ok(indexHtml.includes('OpenAI Decisions API'));
  assert.ok(indexHtml.includes('TypeSafe Jev'));
  assert.equal(indexHtml.includes('100% 本地'), false);
  assert.equal(indexHtml.includes('自动脱敏调试日志'), false);
  assert.equal(indexHtml.includes('分批限流执行'), false);
  assert.ok(indexHtml.includes('Protect real discussions, not censor opinions.'));
  assert.ok(indexHtml.includes('./privacy.html'));
  assert.ok(indexHtml.includes('https://github.com/Pls-1q43/Troller-Breaker'));
  assert.ok(indexHtml.includes('https://github.com/Pls-1q43/Troller-Breaker/releases'));
  assert.equal(indexHtml.includes('href="https://github.com"'), false);
  assert.ok(indexHtml.includes('gemini-decision-2'));
  assert.ok(indexHtml.includes('Decision 1'));
  assert.equal(indexHtml.includes('完全在本地运行'), false);
  assert.ok(indexHtml.includes('队列操作冲突'));
  assert.ok(indexHtml.includes('duplicate AI API calls'));
  assert.ok(indexHtml.includes('$0.35–$0.45'));
  assert.ok(indexHtml.includes('$0.042'));
  const cwsUrl =
    'https://chromewebstore.google.com/detail/%E5%96%B7%E5%AD%90%E6%9D%80%E6%89%8B-troller-breaker-%E5%BE%AE%E5%8D%9A-x/dcgcpiagkpfdjhgnapdakibgbfbedhlg';
  assert.ok(indexHtml.includes(`href="${cwsUrl}" id="nav-install-link"`));
  assert.ok(indexHtml.includes(`href="${cwsUrl}" id="hero-install-link"`));
  assert.ok(indexHtml.includes(`href="${cwsUrl}" id="cws-install-link"`));

  const docsIcon = fs.readFileSync('docs/icon.png');
  assert.equal(docsIcon.readUInt32BE(16), 128);
  assert.equal(docsIcon.readUInt32BE(20), 128);
  assert.ok(fs.existsSync('docs/.nojekyll'));

  const workflowYaml = fs.readFileSync('.github/workflows/cws-publish.yml', 'utf8');
  assert.equal(
    /^\s*if:.*secrets\./m.test(workflowYaml),
    false,
    'GitHub Actions step if: must not reference secrets context directly',
  );
  assert.equal(
    /^\s*if:.*secrets\./m.test(CWS_LAUNCH_KIT.githubActionsYaml),
    false,
    'CWS_LAUNCH_KIT.githubActionsYaml must not reference secrets context in if:',
  );
  assert.equal(workflowYaml.trim(), CWS_LAUNCH_KIT.githubActionsYaml.trim());
});

