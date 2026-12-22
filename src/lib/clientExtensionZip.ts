import JSZip from 'jszip';
import { buildExtensionFiles } from './extensionBuilder';
import { getBundledIconBytes } from './iconAssets';
import {
  DEFAULT_POLICY_CONFIG,
  clampThreshold,
  normalizeDecisionProviderSettings,
  normalizeExtensionLanguage,
  normalizePlatformConfigs,
} from './policy';
import type { GuardPolicyConfig } from './types';

import { EXTENSION_ZIP_FILENAME } from './extensionConstants';
export { EXTENSION_ZIP_FILENAME };

export function parsePolicyPayload(raw: unknown): Partial<GuardPolicyConfig> | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Partial<GuardPolicyConfig>)
        : undefined;
    } catch {
      return undefined;
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Partial<GuardPolicyConfig>;
  }
  return undefined;
}

export function normalizeExtensionPolicy(
  raw: Partial<GuardPolicyConfig> | undefined,
): GuardPolicyConfig {
  const platforms = normalizePlatformConfigs(raw?.platforms, raw?.dryRun);
  return {
    ...DEFAULT_POLICY_CONFIG,
    ...raw,
    platforms,
    language: normalizeExtensionLanguage(raw?.language),
    decisionProvider: normalizeDecisionProviderSettings(raw?.decisionProvider),
    dryRun: platforms.weibo.mode === 'spare',
    unfriendlyThreshold: clampThreshold(
      raw?.unfriendlyThreshold ?? DEFAULT_POLICY_CONFIG.unfriendlyThreshold,
    ),
    minHostilityScore:
      typeof raw?.minHostilityScore === 'number' && Number.isFinite(raw.minHostilityScore)
        ? Math.min(3, Math.max(0, raw.minHostilityScore))
        : DEFAULT_POLICY_CONFIG.minHostilityScore,
    pollIntervalMinutes:
      typeof raw?.pollIntervalMinutes === 'number' && Number.isFinite(raw.pollIntervalMinutes)
        ? Math.min(60, Math.max(1, Math.round(raw.pollIntervalMinutes)))
        : DEFAULT_POLICY_CONFIG.pollIntervalMinutes,
    recentWindowHours:
      typeof raw?.recentWindowHours === 'number' && Number.isFinite(raw.recentWindowHours)
        ? Math.min(168, Math.max(1, Math.round(raw.recentWindowHours)))
        : DEFAULT_POLICY_CONFIG.recentWindowHours,
    notifyOnDelete:
      typeof raw?.notifyOnDelete === 'boolean'
        ? raw.notifyOnDelete
        : DEFAULT_POLICY_CONFIG.notifyOnDelete,
    autoWhitelistSelf:
      typeof raw?.autoWhitelistSelf === 'boolean'
        ? raw.autoWhitelistSelf
        : DEFAULT_POLICY_CONFIG.autoWhitelistSelf,
    selfAccounts: raw?.selfAccounts ?? DEFAULT_POLICY_CONFIG.selfAccounts,
    targetCategories: Array.isArray(raw?.targetCategories)
      ? raw.targetCategories
      : DEFAULT_POLICY_CONFIG.targetCategories,
    whitelistUsers: Array.isArray(raw?.whitelistUsers)
      ? raw.whitelistUsers.filter((item): item is string => typeof item === 'string')
      : DEFAULT_POLICY_CONFIG.whitelistUsers,
  };
}

function createClientExtensionArchive(rawPolicy: Partial<GuardPolicyConfig> | undefined): JSZip {
  const policy = normalizeExtensionPolicy(rawPolicy);
  const files = buildExtensionFiles(policy);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  zip.file('icons/icon16.png', getBundledIconBytes(16));
  zip.file('icons/icon48.png', getBundledIconBytes(48));
  zip.file('icons/icon128.png', getBundledIconBytes(128));

  return zip;
}

export async function buildClientExtensionZipBytes(
  rawPolicy: Partial<GuardPolicyConfig> | undefined,
): Promise<Uint8Array> {
  const zip = createClientExtensionArchive(rawPolicy);
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function buildClientExtensionZipBlob(
  rawPolicy: Partial<GuardPolicyConfig> | undefined,
): Promise<Blob> {
  const bytes = await buildClientExtensionZipBytes(rawPolicy);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/zip' });
}
