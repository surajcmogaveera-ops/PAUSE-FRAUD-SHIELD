import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
  type AllowedImageMime,
} from '../../shared/types.ts';

export interface ValidatedImage {
  fileName: string;
  mimeType: AllowedImageMime;
  buffer: Buffer;
  base64Clean: string;
  width: number;
  height: number;
  byteSize: number;
}

export type ImageValidationResult =
  | { ok: true; image: ValidatedImage }
  | { ok: false; error: string };

function detectSignatureMime(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // Skip padding FF bytes
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }

    const segmentLength = buf.readUInt16BE(offset + 2);
    if (segmentLength < 2) return null;

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof && offset + 8 < buf.length) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }

    offset += 2 + segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunkHeader = buf.subarray(12, 16).toString('ascii');

  if (chunkHeader === 'VP8 ' && buf.length >= 30) {
    // Keyframe start code check 0x9d 0x01 0x2a at offset 23..25
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { width, height };
    }
  }

  if (chunkHeader === 'VP8L' && buf.length >= 25) {
    if (buf[20] === 0x2f) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width, height };
    }
  }

  if (chunkHeader === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }

  return null;
}

export function validateUploadedImage(input: {
  name: string;
  mimeType: AllowedImageMime;
  base64Data: string;
}): ImageValidationResult {
  const safeName = input.name.replace(/[^\w.\- ]+/g, '_').slice(0, 80) || 'image';

  // Strip optional data URI prefix if passed
  const cleanBase64 = input.base64Data.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').trim();
  if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    return {
      ok: false,
      error: `File "${safeName}" is not valid base64 image data.`,
    };
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    return {
      ok: false,
      error: `File "${safeName}" appears empty.`,
    };
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `File "${safeName}" exceeds the 4 MB upload limit.`,
    };
  }

  const signatureMime = detectSignatureMime(buffer);
  if (!signatureMime) {
    return {
      ok: false,
      error: `File "${safeName}" failed image signature verification. Only authentic PNG, JPEG, and WebP images are accepted.`,
    };
  }

  if (signatureMime !== input.mimeType) {
    return {
      ok: false,
      error: `File "${safeName}" claims to be ${input.mimeType}, but its file signature is ${signatureMime}.`,
    };
  }

  let dims: { width: number; height: number } | null = null;
  if (signatureMime === 'image/png') {
    dims = parsePngDimensions(buffer);
  } else if (signatureMime === 'image/jpeg') {
    dims = parseJpegDimensions(buffer);
  } else if (signatureMime === 'image/webp') {
    dims = parseWebpDimensions(buffer);
  }

  if (!dims || dims.width <= 0 || dims.height <= 0) {
    return {
      ok: false,
      error: `Could not read valid image dimensions from "${safeName}".`,
    };
  }

  if (dims.width > MAX_IMAGE_DIMENSION || dims.height > MAX_IMAGE_DIMENSION) {
    return {
      ok: false,
      error: `Image "${safeName}" (${dims.width}×${dims.height}) exceeds the ${MAX_IMAGE_DIMENSION}px dimension limit.`,
    };
  }

  if (dims.width * dims.height > MAX_IMAGE_PIXELS) {
    return {
      ok: false,
      error: `Image "${safeName}" exceeds the 12-megapixel limit.`,
    };
  }

  return {
    ok: true,
    image: {
      fileName: safeName,
      mimeType: signatureMime,
      buffer,
      base64Clean: cleanBase64,
      width: dims.width,
      height: dims.height,
      byteSize: buffer.length,
    },
  };
}
