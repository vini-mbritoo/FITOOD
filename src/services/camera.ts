import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export type PhotoCaptureResult =
  | { status: 'ok'; dataUrl: string }
  | { status: 'use-web-fallback' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

const NATIVE_CAPTURE_MAX_SIZE = 1280;

export async function captureMealPhoto(source: 'camera' | 'gallery'): Promise<PhotoCaptureResult> {
  if (!Capacitor.isNativePlatform()) {
    return { status: 'use-web-fallback' };
  }

  try {
    if (source === 'camera') {
      const permission = await Camera.requestPermissions({
        permissions: ['camera'],
      });
      if (permission.camera === 'denied') {
        return {
          status: 'error',
          message:
            'Permissão de câmera negada. Autorize nas configurações do Android ou escolha uma foto da galeria.',
        };
      }
    }

    const photo = await Camera.getPhoto({
      quality: 80,
      width: NATIVE_CAPTURE_MAX_SIZE,
      height: NATIVE_CAPTURE_MAX_SIZE,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      correctOrientation: true,
    });

    if (!photo.dataUrl) {
      return { status: 'cancelled' };
    }

    return { status: 'ok', dataUrl: photo.dataUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('cancel') || message.includes('dismiss')) {
      return { status: 'cancelled' };
    }
    if (source === 'gallery') {
      return { status: 'use-web-fallback' };
    }
    return {
      status: 'error',
      message: 'Não foi possível abrir a câmera do dispositivo. Tente novamente ou adicione manualmente.',
    };
  }
}
