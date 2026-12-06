import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEscPosReceiptBytes, getUsbConnectionStatus } from '../src/lib/usbPrinter.js';

test('USB Printer helper builds valid ESC/POS receipt bytes and reports SSR-safe status', () => {
  const status = getUsbConnectionStatus();
  assert.equal(status.usbConnected, false);
  assert.equal(status.serialConnected, false);

  const bytes = buildEscPosReceiptBytes({
    shopName: 'Al-Madina Mobile',
    currency: 'PKR',
    receipt: {
      id: 'BILL-101',
      total: 1500,
      items: [{ name: 'USB-C Cable', variantName: 'Fast', qty: 2, price: 750 }]
    }
  });

  assert.ok(bytes instanceof Uint8Array);
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /Al-Madina Mobile/);
  assert.match(text, /BILL-101/);
  assert.match(text, /USB-C Cable/);
  assert.match(text, /PKR 1,500|PKR 1500/);
});
