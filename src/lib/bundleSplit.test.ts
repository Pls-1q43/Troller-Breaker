import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX_CHUNK_BYTES = 500 * 1000; // 500 kB (matches Vite's chunkSizeWarningLimit)

test('production build keeps entry and all JS chunks below 500 kB and excludes lazy modules from entry', () => {
  const rootDir = process.cwd();
  const result = spawnSync('npx', ['vite', 'build'], {
    cwd: rootDir,
    encoding: 'utf8',
  });

  assert.equal(
    result.status,
    0,
    `vite build failed with status ${result.status}:\n${result.stdout}\n${result.stderr}`,
  );

  const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assert.equal(
    /larger than 500 kB/i.test(combinedOutput),
    false,
    `Vite build emitted a >500 kB chunk warning:\n${combinedOutput}`,
  );

  const distDir = path.join(rootDir, 'dist');
  const assetsDir = path.join(distDir, 'assets');
  const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const entryMatch = indexHtml.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/);
  assert.ok(entryMatch, 'Could not find entry script tag in dist/index.html');

  const entryPath = path.join(distDir, entryMatch[1].replace(/^\//, ''));
  const entryStat = fs.statSync(entryPath);
  assert.ok(
    entryStat.size < MAX_CHUNK_BYTES,
    `Entry chunk ${entryMatch[1]} is ${entryStat.size} bytes, exceeding ${MAX_CHUNK_BYTES} bytes`,
  );

  const jsFiles = fs
    .readdirSync(assetsDir)
    .filter((file) => file.endsWith('.js'));
  assert.ok(jsFiles.length > 1, 'Expected multiple code-split JS chunks in dist/assets/');

  for (const file of jsFiles) {
    const filePath = path.join(assetsDir, file);
    const size = fs.statSync(filePath).size;
    assert.ok(
      size < MAX_CHUNK_BYTES,
      `Chunk dist/assets/${file} is ${size} bytes, exceeding ${MAX_CHUNK_BYTES} bytes`,
    );
  }

  const entryCode = fs.readFileSync(entryPath, 'utf8');
  const forbiddenInEntry: Record<string, string[]> = {
    jszip: ['generateAsync', 'DEFLATE'],
    extensionBuilder: ['manifest_version', 'discoverThreadsHideMutation'],
    extensionI18n: ['EXTENSION_LOCALE_MESSAGES', 'zh_TW'],
    iconAssets: ['iVBORw0KGgo'],
    cwsLaunchKit: ['troller-breaker-v1.1.4-cws-submission-kit.zip'],
    CwsLaunchKitPanel: ['GitHub Actions 自动发版', '宣传图与截图导出'],
    PotentialTrollsView: ['暂无潜在喷子记录', '高频恶意账号'],
    PolicyView: ['恢复默认策略', '自定义判定模型'],
    AuditLogView: ['导出 CSV', '清空已检测记录'],
    ExtensionStudioView: ['studio-download-btn', 'preview-onboarding-btn'],
    OnboardingModal: ['onboarding-title', '不是为了“审查”，而是为了维护讨论'],
  };

  for (const [moduleName, markers] of Object.entries(forbiddenInEntry)) {
    for (const marker of markers) {
      assert.equal(
        entryCode.includes(marker),
        false,
        `Entry chunk unexpectedly contains ${moduleName} marker "${marker}"`,
      );
    }
  }
});
