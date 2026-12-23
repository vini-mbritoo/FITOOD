import { describe, expect, it } from 'vitest';
import {
  hasValidImageMagicBytes,
  validateImageFile,
  verifyImageFileSignature,
} from '../utils/imageProcessor';

describe('imageProcessor — segurança de upload (SEC-12)', () => {
  it('aceita MIME permitido dentro do limite de 10 MB', () => {
    expect(validateImageFile({ type: 'image/jpeg', size: 2048 }).valid).toBe(true);
    expect(validateImageFile({ type: 'image/png', size: 1024 }).valid).toBe(true);
    expect(validateImageFile({ type: 'image/webp', size: 4096 }).valid).toBe(true);
  });

  it('rejeita MIME não suportado, arquivo vazio e arquivo acima de 10 MB', () => {
    expect(validateImageFile({ type: 'image/svg+xml', size: 512 }).valid).toBe(false);
    expect(validateImageFile({ type: 'text/html', size: 512 }).valid).toBe(false);
    expect(validateImageFile({ type: 'image/jpeg', size: 0 }).valid).toBe(false);
    expect(validateImageFile({ type: 'image/jpeg', size: 11 * 1024 * 1024 }).valid).toBe(false);
  });

  it('valida magic bytes reais de JPEG, PNG e WebP', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const fake = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0, 0, 0, 0]);

    expect(hasValidImageMagicBytes(jpeg)).toBe(true);
    expect(hasValidImageMagicBytes(png)).toBe(true);
    expect(hasValidImageMagicBytes(webp)).toBe(true);
    expect(hasValidImageMagicBytes(fake)).toBe(false);
  });

  it('rejeita arquivo texto disfarçado de image/jpeg via verifyImageFileSignature', async () => {
    const spoofed = new File(['<script>alert(1)</script>'], 'prato.jpg', { type: 'image/jpeg' });
    expect(await verifyImageFileSignature(spoofed)).toBe(false);

    const realHeader = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0x01])],
      'prato.jpg',
      { type: 'image/jpeg' }
    );
    expect(await verifyImageFileSignature(realHeader)).toBe(true);
  });
});
