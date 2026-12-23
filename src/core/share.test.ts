import { describe, expect, it } from 'vitest';
import { decodeShareHash, encodeShareHash, MAX_SHARE_HASH_BYTES } from './share';
import { VIZ_TEMPLATES } from './templates';

describe('client-side #doc= share codec', () => {
  it('round-trips a full starter template well within the 16 KB cap', () => {
    const source = VIZ_TEMPLATES[0]!.markdown;
    const encoded = encodeShareHash(source);
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    expect(encoded.encodedBytes).toBeLessThan(MAX_SHARE_HASH_BYTES);
    const decoded = decodeShareHash(encoded.hash);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.markdown).toBe(source);
  });

  it('rejects documents that exceed the 16 KB compressed URL cap', () => {
    // Generate high-entropy pseudo-random content so zlib cannot compress it below 16 KB
    const chunks: string[] = [];
    for (let i = 0; i < 4000; i += 1) {
      chunks.push(((i * 2654435761) >>> 0).toString(36));
    }
    const hugeDoc = chunks.join('-');
    const encoded = encodeShareHash(hugeDoc);
    expect(encoded.ok).toBe(false);
    if (encoded.ok) return;
    expect(encoded.reason).toBe('too-large');
    expect(encoded.message).toContain('Download the .viz.md file');
  });

  it('returns an error for malformed hashes', () => {
    const decoded = decodeShareHash('#doc=not-valid-zlib!!!');
    expect(decoded.ok).toBe(false);
  });
});
