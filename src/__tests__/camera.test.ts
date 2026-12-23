import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(),
  requestPermissions: vi.fn(),
  getPhoto: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocks.isNativePlatform,
  },
}));

vi.mock('@capacitor/camera', () => ({
  Camera: {
    requestPermissions: mocks.requestPermissions,
    getPhoto: mocks.getPhoto,
  },
  CameraResultType: { DataUrl: 'dataUrl' },
  CameraSource: { Camera: 'CAMERA', Photos: 'PHOTOS' },
}));

import { captureMealPhoto } from '../services/camera';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('captureMealPhoto', () => {
  it('retorna use-web-fallback fora de plataforma nativa', async () => {
    mocks.isNativePlatform.mockReturnValue(false);
    const result = await captureMealPhoto('camera');
    expect(result).toEqual({ status: 'use-web-fallback' });
  });

  it('retorna foto da câmera quando permissão nativa é concedida e redimensiona para 1280px', async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.requestPermissions.mockResolvedValue({ camera: 'granted' });
    mocks.getPhoto.mockResolvedValue({ dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' });

    const result = await captureMealPhoto('camera');
    expect(result).toEqual({ status: 'ok', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' });
    expect(mocks.requestPermissions).toHaveBeenCalledWith({ permissions: ['camera'] });
    expect(mocks.getPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ width: 1280, height: 1280, source: 'CAMERA' })
    );
  });

  it('abre galeria nativa (Photo Picker) sem chamar requestPermissions de photos', async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.getPhoto.mockResolvedValue({ dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' });

    const result = await captureMealPhoto('gallery');
    expect(result).toEqual({ status: 'ok', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' });
    expect(mocks.requestPermissions).not.toHaveBeenCalled();
    expect(mocks.getPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ width: 1280, height: 1280, source: 'PHOTOS' })
    );
  });

  it('usa fallback web se o Photo Picker nativo da galeria lançar erro inesperado', async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.getPhoto.mockRejectedValue(new Error('Unable to resolve photo activity'));

    const result = await captureMealPhoto('gallery');
    expect(result).toEqual({ status: 'use-web-fallback' });
  });

  it('trata permissão de câmera negada com mensagem clara', async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.requestPermissions.mockResolvedValue({ camera: 'denied' });

    const result = await captureMealPhoto('camera');
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.message).toMatch(/permissão de câmera negada/i);
    }
  });

  it('trata cancelamento do usuário silenciosamente', async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.getPhoto.mockRejectedValue(new Error('User cancelled photos app'));

    const result = await captureMealPhoto('gallery');
    expect(result).toEqual({ status: 'cancelled' });
  });
});
