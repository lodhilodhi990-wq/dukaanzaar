import crypto from 'crypto';

const SECRET_KEY = process.env.RECEIPT_TOKEN_SECRET || 'dukaanzaar_receipt_signing_secret_2026';

export function generateServerSignedToken(saleId, expiresAt) {
  const data = `${saleId}:${expiresAt}`;
  const hmac = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(data)
    .digest('hex')
    .substring(0, 16);
  return `${saleId}_${expiresAt}_${hmac}`;
}

export function verifyReceiptToken(saleId, token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Invalid or Tampered Receipt Link: Missing token.' };
  }

  const parts = token.split('_');
  if (parts.length !== 3) {
    return { valid: false, error: 'Invalid or Tampered Receipt Link: Malformed token.' };
  }

  const [tokenSaleId, expiresAtStr, providedHmac] = parts;
  const expiresAt = Number(expiresAtStr);

  if (String(tokenSaleId) !== String(saleId)) {
    return { valid: false, error: 'Invalid or Tampered Receipt Link: Sale ID mismatch.' };
  }

  const expectedHmac = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(`${tokenSaleId}:${expiresAtStr}`)
    .digest('hex')
    .substring(0, 16);

  const bufProvided = Buffer.from(String(providedHmac));
  const bufExpected = Buffer.from(expectedHmac);
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return { valid: false, error: 'Invalid or Tampered Receipt Link: Signature verification failed.' };
  }

  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return { valid: false, expired: true, error: 'Receipt Link Expired: This online bill link has passed its validity window.' };
  }

  return { valid: true, expiresAt };
}
