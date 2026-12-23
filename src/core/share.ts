import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate';

export const MAX_SHARE_HASH_BYTES = 16_384; // 16 KB safe URL hash limit across browsers & chat apps
export const MAX_DECOMPRESSED_BYTES = 512_000; // 512 KB decompression safety cap

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export type EncodeShareResult =
  | {
      ok: true;
      hash: string;
      encodedBytes: number;
      limitBytes: number;
    }
  | {
      ok: false;
      reason: 'too-large';
      encodedBytes: number;
      limitBytes: number;
      message: string;
    };

export function encodeShareHash(markdown: string): EncodeShareResult {
  const raw = strToU8(markdown);
  const compressed = zlibSync(raw, { level: 9 });
  const encoded = bytesToBase64Url(compressed);
  const hash = `#doc=${encoded}`;
  const encodedBytes = hash.length;

  if (encodedBytes > MAX_SHARE_HASH_BYTES) {
    const kb = (encodedBytes / 1024).toFixed(1);
    const limitKb = (MAX_SHARE_HASH_BYTES / 1024).toFixed(0);
    return {
      ok: false,
      reason: 'too-large',
      encodedBytes,
      limitBytes: MAX_SHARE_HASH_BYTES,
      message: `This diagram is ${kb} KB compressed (limit is ${limitKb} KB for client-side links). Download the .viz.md file to share instead.`,
    };
  }

  return {
    ok: true,
    hash,
    encodedBytes,
    limitBytes: MAX_SHARE_HASH_BYTES,
  };
}

export function buildShareUrl(markdown: string, origin: string): EncodeShareResult & { url?: string } {
  const result = encodeShareHash(markdown);
  if (!result.ok) return result;
  return {
    ...result,
    url: `${origin.replace(/\/$/, '')}/view${result.hash}`,
  };
}

export type DecodeShareResult =
  | { ok: true; markdown: string }
  | { ok: false; error: string };

export function decodeShareHash(hash: string): DecodeShareResult {
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  const match = /(?:^|&)doc=([A-Za-z0-9_-]+)/.exec(clean);
  if (!match?.[1]) {
    return { ok: false, error: 'No shared document found in URL hash.' };
  }
  if (match[1].length > MAX_SHARE_HASH_BYTES * 2) {
    return { ok: false, error: 'Shared URL payload exceeds maximum allowed size.' };
  }

  try {
    const compressed = base64UrlToBytes(match[1]);
    const decompressed = unzlibSync(compressed);
    if (decompressed.length > MAX_DECOMPRESSED_BYTES) {
      return { ok: false, error: 'Decompressed document exceeds 512 KB safety limit.' };
    }
    return { ok: true, markdown: strFromU8(decompressed) };
  } catch {
    return { ok: false, error: 'Could not decode shared visualization link.' };
  }
}
