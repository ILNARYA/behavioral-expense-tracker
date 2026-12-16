import QRCode from 'qrcode';

/** Локальная генерация QR-кода (без внешних CDN) в виде data URL. */
export async function generateQRCodeDataUrl(text: string, width = 320): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#1e1b4b',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.error('Failed to generate QR code', err);
    return '';
  }
}
