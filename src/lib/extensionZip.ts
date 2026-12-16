import JSZip from 'jszip';
import { buildExtensionFiles } from './extensionBuilder';
import { normalizeExtensionPolicy, parsePolicyPayload } from './clientExtensionZip';
import { generateShieldIconPng } from './pngIcon';
import type { GuardPolicyConfig } from './types';

export { normalizeExtensionPolicy, parsePolicyPayload };

export async function buildExtensionZipBuffer(
  rawPolicy: Partial<GuardPolicyConfig> | undefined,
): Promise<Buffer> {
  const policy = normalizeExtensionPolicy(rawPolicy);
  const files = buildExtensionFiles(policy);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  zip.file('icons/icon16.png', generateShieldIconPng(16));
  zip.file('icons/icon48.png', generateShieldIconPng(48));
  zip.file('icons/icon128.png', generateShieldIconPng(128));

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}
