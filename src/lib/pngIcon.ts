import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crcBuf]);
}

function tryLoadPreRenderedIcon(size: number): Buffer | null {
  const filename = `icon${size}.png`;
  const candidates = [
    path.resolve(__dirname, '../../public/icons', filename),
    path.resolve(process.cwd(), 'public/icons', filename),
    path.resolve(process.cwd(), 'dist/icons', filename),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      const buf = readFileSync(candidate);
      if (buf.length > 24 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
        return buf;
      }
    }
  }
  return null;
}

/**
 * Returns the Troller Breaker (绯红一闪) PNG icon at the requested square size (16, 48, 128, etc.).
 * Prefers the pre-rendered cropped high-res PNG asset from public/icons/icon{size}.png,
 * and falls back to a crisp zero-dependency procedural rendering of the same emblem.
 */
export function generateShieldIconPng(size: number): Buffer {
  const cached = tryLoadPreRenderedIcon(size);
  if (cached) return cached;

  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const radius = width * 0.5;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type None

    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const nx = (x - cx) / radius;
      const ny = (y - cy) / radius;

      // Rounded-square deep obsidian navy background (#0B1228)
      const cornerDist = Math.hypot(
        Math.max(0, Math.abs(nx) - 0.56),
        Math.max(0, Math.abs(ny) - 0.56),
      );
      if (cornerDist > 0.44) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Speech bubble body + bottom-right tail
      const inBubbleBody = Math.hypot(nx / 0.62, ny / 0.58) <= 1;
      const inTail =
        nx >= 0.16 &&
        nx <= 0.58 &&
        ny >= 0.22 &&
        ny <= 0.64 &&
        ny >= nx * 0.72 + 0.05 &&
        ny <= nx * 1.38 + 0.08;
      const inBubble = inBubbleBody || inTail;

      // Diagonal anime crimson blade slash from bottom-left to top-right (u along blade, v perpendicular)
      const u = (nx - ny) / Math.SQRT2; // -1.1..+1.1 along slash
      const v = (nx + ny) / Math.SQRT2; // perpendicular distance
      const bladeLen = 1.05;
      const taper = Math.max(0, 1 - Math.abs(u) / bladeLen);
      const halfBlade = 0.145 * Math.pow(taper, 0.75);
      const inSlashGap = Math.abs(u) <= bladeLen && Math.abs(v) <= halfBlade + 0.065;
      const inBladeOuter = Math.abs(u) <= bladeLen && Math.abs(v) <= halfBlade;
      const inBladeCore = Math.abs(u) <= bladeLen * 0.85 && Math.abs(v) <= halfBlade * 0.46;

      if (inBladeCore) {
        // Bright scarlet-coral inner glow (#FF5A5F)
        raw[px] = 255;
        raw[px + 1] = 90;
        raw[px + 2] = 95;
        raw[px + 3] = 255;
      } else if (inBladeOuter) {
        // Vivid crimson blade edge (#E11D48)
        raw[px] = 225;
        raw[px + 1] = 29;
        raw[px + 2] = 72;
        raw[px + 3] = 255;
      } else if (inBubble && !inSlashGap) {
        // Crisp white speech bubble
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        // Deep obsidian navy (#0B1228)
        raw[px] = 11;
        raw[px + 1] = 18;
        raw[px + 2] = 40;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
