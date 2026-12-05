// Standards-Compliant QR & Code 128 Barcode Engine for DukaanZaar
// - Permanent QR payload format: DZ1|<tenantId>|<variantId>|<sku> (NEVER embeds mutable price!)
// - Strict cross-tenant QR rejection
// - Authentic ISO-18004 QR SVG / PNG data URL via `qrcode`
// - Authentic Code 128 Subset B bar pattern generator (Modulo 103 checksum verified)

import QRCode from 'qrcode';
import crypto from 'node:crypto';

export function generateProductSku(categoryCode = 'GEN', suffixSeed = null) {
  const cleanCat = String(categoryCode || 'GEN').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'GEN';
  const rand = suffixSeed
    ? String(suffixSeed).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6).padEnd(6, '0')
    : crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `DZ-${cleanCat}-${rand}`;
}

export function buildPermanentQrPayload(tenantId, variantId, sku) {
  if (!tenantId || !variantId) {
    throw new Error('tenantId and variantId are required to build permanent QR payload');
  }
  const safeTenant = String(tenantId).replace(/\|/g, '_').trim();
  const safeVariant = String(variantId).replace(/\|/g, '_').trim();
  const safeSku = String(sku || safeVariant).replace(/\|/g, '_').trim();
  return `DZ1|${safeTenant}|${safeVariant}|${safeSku}`;
}

export function parseAndVerifyQrPayload(rawPayload, currentTenantId = null) {
  const raw = String(rawPayload || '').trim();
  if (!raw) return { valid: false, format: 'EMPTY', error: 'Empty scan payload' };

  if (raw.startsWith('DZ1|')) {
    const parts = raw.split('|');
    if (parts.length < 3 || !parts[1] || !parts[2]) {
      return { valid: false, format: 'DZ1_MALFORMED', error: 'Malformed DukaanZaar QR payload' };
    }
    const [, tenantId, variantId, sku = ''] = parts;
    if (currentTenantId && tenantId !== currentTenantId) {
      return {
        valid: false,
        crossTenantBlocked: true,
        format: 'DZ1',
        tenantId,
        variantId,
        sku,
        error: 'Security block: this QR sticker belongs to another shop tenant'
      };
    }
    return {
      valid: true,
      crossTenantBlocked: false,
      format: 'DZ1',
      tenantId,
      variantId,
      sku
    };
  }

  // Standard manufacturer EAN-13 / UPC / Code 128 barcode
  return {
    valid: true,
    crossTenantBlocked: false,
    format: 'BARCODE',
    barcode: raw
  };
}

export async function generateQrSvg(payload, size = 180) {
  return QRCode.toString(String(payload), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: size
  });
}

export async function generateQrPngDataUrl(payload, size = 240) {
  return QRCode.toDataURL(String(payload), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: size
  });
}

// Complete Code 128 Bar Width Patterns (indices 0..106) per ISO/IEC 15417
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'
];

export function encodeCode128BValues(text) {
  const str = String(text || '').replace(/[^\x20-\x7E]/g, '-');
  if (!str) return null;
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < str.length; i++) {
    const val = str.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103); // Modulo 103 check character
  codes.push(106); // Stop symbol
  return { codes, normalizedText: str };
}

export function generateCode128Svg(text, { height = 46, moduleWidth = 1.6, quietModules = 10, showText = true } = {}) {
  const encoded = encodeCode128BValues(text);
  if (!encoded) return '';
  let modules = [];
  for (const c of encoded.codes) {
    const pat = CODE128_PATTERNS[c];
    for (let i = 0; i < pat.length; i++) {
      modules.push({ isBar: i % 2 === 0, width: Number(pat[i]) });
    }
  }
  const totalModuleUnits = quietModules * 2 + modules.reduce((acc, m) => acc + m.width, 0);
  const svgWidth = Math.ceil(totalModuleUnits * moduleWidth);
  const textHeight = showText ? 14 : 0;
  const svgHeight = height + textHeight;

  let x = quietModules * moduleWidth;
  const rects = [];
  for (const m of modules) {
    const w = m.width * moduleWidth;
    if (m.isBar) {
      rects.push(`<rect x="${x.toFixed(2)}" y="2" width="${w.toFixed(2)}" height="${height - 4}" fill="#000000"/>`);
    }
    x += w;
  }

  const labelEl = showText
    ? `<text x="${(svgWidth / 2).toFixed(1)}" y="${height + 10}" font-family="monospace" font-size="10" text-anchor="middle" fill="#111111">${encoded.normalizedText.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="Barcode ${encoded.normalizedText}">${`<rect width="100%" height="100%" fill="#ffffff"/>`}${rects.join('')}${labelEl}</svg>`;
}
