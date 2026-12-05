import jsQR from 'jsqr';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { ValidatedImage } from '../validators/imageValidator.ts';

export interface QrDecodeResult {
  payloads: string[];
  method: 'local_server_qr' | 'local_client_qr' | 'none';
}

type JsQrFn = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
) => { data: string } | null;

function resolveJsQr(): JsQrFn {
  const mod = jsQR as unknown as { default?: JsQrFn } | JsQrFn;
  if (typeof mod === 'function') return mod;
  if (mod && typeof mod.default === 'function') return mod.default;
  throw new Error('QR decoder function unavailable');
}

function resolveJpegDecode() {
  const mod = jpeg as unknown as {
    decode?: typeof jpeg.decode;
    default?: { decode: typeof jpeg.decode };
  };
  if (typeof mod.decode === 'function') return mod.decode;
  if (mod.default && typeof mod.default.decode === 'function') return mod.default.decode;
  throw new Error('JPEG decoder unavailable');
}

function resolvePngSyncRead() {
  const mod = PNG as unknown as {
    sync?: { read: (buf: Buffer) => { width: number; height: number; data: Buffer } };
  };
  if (mod?.sync?.read) return mod.sync.read;
  throw new Error('PNG decoder unavailable');
}

function sanitizeQrString(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 2000);
}

export function decodeQrFromImage(
  image: ValidatedImage,
  clientQrPayloads: string[] = [],
): QrDecodeResult {
  const payloads: string[] = [];
  let method: QrDecodeResult['method'] = 'none';

  try {
    const runJsQr = resolveJsQr();

    if (image.mimeType === 'image/png') {
      const readPng = resolvePngSyncRead();
      const decoded = readPng(image.buffer);
      const rgba = new Uint8ClampedArray(
        decoded.data.buffer,
        decoded.data.byteOffset,
        decoded.data.byteLength,
      );
      const qr = runJsQr(rgba, decoded.width, decoded.height);
      if (qr?.data) {
        const cleaned = sanitizeQrString(qr.data);
        if (cleaned) {
          payloads.push(cleaned);
          method = 'local_server_qr';
        }
      }
    } else if (image.mimeType === 'image/jpeg') {
      const decodeJpeg = resolveJpegDecode();
      const decoded = decodeJpeg(image.buffer, {
        useTArray: true,
        formatAsRGBA: true,
        maxMemoryUsageInMB: 64,
      });
      const rgba = new Uint8ClampedArray(
        decoded.data.buffer,
        decoded.data.byteOffset,
        decoded.data.byteLength,
      );
      const qr = runJsQr(rgba, decoded.width, decoded.height);
      if (qr?.data) {
        const cleaned = sanitizeQrString(qr.data);
        if (cleaned) {
          payloads.push(cleaned);
          method = 'local_server_qr';
        }
      }
    }
  } catch {
    // Non-fatal: corrupted pixel stream or non-QR image falls through safely
  }

  // Incorporate locally browser-decoded QR payloads (especially for WebP images) safely
  if (payloads.length === 0 && clientQrPayloads.length > 0) {
    for (const candidate of clientQrPayloads) {
      const cleaned = sanitizeQrString(candidate);
      if (cleaned && !payloads.includes(cleaned)) {
        payloads.push(cleaned);
      }
    }
    if (payloads.length > 0) {
      method = 'local_client_qr';
    }
  }

  return { payloads, method };
}

export function inspectQrPayloadRisks(payload: string): {
  scheme: string;
  findings: string[];
} {
  const trimmed = payload.trim();
  const findings: string[] = [];
  let scheme = 'plain_text';

  if (/^upi:\/\/pay/i.test(trimmed)) {
    scheme = 'upi_payment';
    findings.push(
      'QR code encodes a UPI payment request (`upi://pay`). Scanning and entering your UPI PIN sends money—it never receives money.',
    );
  } else if (/^https?:\/\//i.test(trimmed)) {
    scheme = trimmed.toLowerCase().startsWith('http://') ? 'http_url' : 'https_url';
    if (scheme === 'http_url') {
      findings.push('QR code opens an unencrypted "http://" web link.');
    }
  } else if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) {
    scheme = 'unsafe_scheme';
    findings.push('QR code uses an unusual or unsafe URI scheme.');
  } else if (/^(?:tel:|smsto:|sms:)/i.test(trimmed)) {
    scheme = 'phone_or_sms';
    findings.push('QR code attempts to dial a phone number or pre-fill an SMS message.');
  }

  return { scheme, findings };
}
