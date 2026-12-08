/**
 * Direct USB Thermal Printer (WebUSB / Web Serial) + 58mm/80mm Browser Print Fallback
 * Allows PC users without Bluetooth to print receipts directly from the Web App without installing any native app.
 */

const PAPER_WIDTH_KEY = 'dz_thermal_paper_mm';
const AUTO_PRINT_KEY = 'dz_auto_print_receipt';
const DRAWER_KICK_KEY = 'dz_cash_drawer_kick';

let activeUsbDevice = null;
let activeUsbEndpointOut = null;
let activeSerialPort = null;

export function getPaperWidthMm() {
  if (typeof window === 'undefined') return 80;
  const saved = Number(window.localStorage.getItem(PAPER_WIDTH_KEY));
  return saved === 58 ? 58 : 80;
}

export function setPaperWidthMm(mm) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PAPER_WIDTH_KEY, mm === 58 ? '58' : '80');
}

export function getAutoPrintEnabled() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(AUTO_PRINT_KEY) === '1';
}

export function setAutoPrintEnabled(enabled) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTO_PRINT_KEY, enabled ? '1' : '0');
}

export function getCashDrawerKickEnabled() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(DRAWER_KICK_KEY) === '1';
}

export function setCashDrawerKickEnabled(enabled) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DRAWER_KICK_KEY, enabled ? '1' : '0');
}

export async function openCashDrawer() {
  const kickBytes = new Uint8Array([0x1B, 0x70, 0x00, 0x19, 0xFA]);
  if (activeUsbDevice?.opened && activeUsbEndpointOut != null) {
    await activeUsbDevice.transferOut(activeUsbEndpointOut, kickBytes);
    return { mode: 'WEBUSB' };
  }
  if (activeSerialPort?.writable) {
    const writer = activeSerialPort.writable.getWriter();
    try {
      await writer.write(kickBytes);
    } finally {
      writer.releaseLock();
    }
    return { mode: 'WEBSERIAL' };
  }
  throw new Error('Connect a USB/Serial thermal printer first to kick the cash drawer.');
}

export function getUsbConnectionStatus() {
  return {
    webUsbSupported: typeof navigator !== 'undefined' && Boolean(navigator.usb),
    webSerialSupported: typeof navigator !== 'undefined' && Boolean(navigator.serial),
    usbConnected: Boolean(activeUsbDevice?.opened && activeUsbEndpointOut != null),
    usbDeviceName: activeUsbDevice?.productName || activeUsbDevice?.manufacturerName || null,
    serialConnected: Boolean(activeSerialPort?.writable)
  };
}

export async function connectWebUsbPrinter() {
  if (typeof navigator === 'undefined' || !navigator.usb) {
    throw new Error('WebUSB is supported in Google Chrome / Microsoft Edge over HTTPS.');
  }
  const device = await navigator.usb.requestDevice({ filters: [] });
  await device.open();
  if (device.configuration === null && device.configurations?.length > 0) {
    await device.selectConfiguration(device.configurations[0].configurationValue);
  }

  let foundIface = null;
  let foundEp = null;
  for (const iface of device.configuration?.interfaces || []) {
    for (const alt of iface.alternates || []) {
      const outEp = (alt.endpoints || []).find((ep) => ep.direction === 'out');
      if (outEp) {
        foundIface = iface.interfaceNumber;
        foundEp = outEp.endpointNumber;
        break;
      }
    }
    if (foundEp != null) break;
  }

  if (foundIface == null || foundEp == null) {
    await device.close().catch(() => {});
    throw new Error('No writable USB bulk-out endpoint found on this device. Use "Browser Print (58/80mm)" instead.');
  }

  await device.claimInterface(foundIface);
  activeUsbDevice = device;
  activeUsbEndpointOut = foundEp;
  return getUsbConnectionStatus();
}

export async function connectWebSerialPrinter(baudRate = 9600) {
  if (typeof navigator === 'undefined' || !navigator.serial) {
    throw new Error('Web Serial is supported in Google Chrome / Microsoft Edge over HTTPS.');
  }
  const port = await navigator.serial.requestPort();
  await port.open({ baudRate });
  activeSerialPort = port;
  return getUsbConnectionStatus();
}

export function buildEscPosReceiptBytes({ shopName = 'DukaanZaar POS', shopPhone = '', shopAddress = '', currency = 'PKR', receipt }) {
  const widthChars = getPaperWidthMm() === 58 ? 32 : 42;
  const line = '-'.repeat(widthChars);
  const padLR = (left, right) => {
    const l = String(left || '');
    const r = String(right || '');
    const spaces = Math.max(1, widthChars - l.length - r.length);
    return l.slice(0, Math.max(1, widthChars - r.length - 1)) + ' '.repeat(spaces) + r;
  };

  const addr = shopAddress || receipt?.shopAddress || '';
  const phone = shopPhone || receipt?.shopPhone || '';
  const lines = [
    '\x1B\x40', // ESC @ Initialize
    '\x1B\x61\x01', // Center
    '\x1B\x45\x01', // Bold ON
    `${shopName}\n`,
    '\x1B\x45\x00', // Bold OFF
    addr ? `${addr}\n` : '',
    phone ? `Tel: ${phone}\n` : '',
    `${new Date().toLocaleString()}\n`,
    receipt?.id ? `Receipt #: ${receipt.id}\n` : '',
    '\x1B\x61\x00', // Left align
    `${line}\n`,
    `${padLR('Items', 'Price')}\n`,
    `${line}\n`
  ];

  for (const item of receipt?.items || []) {
    const qty = Number(item.qty || 1);
    const basis = Math.max(1, Number(item.basis || 1));
    const price = Number(item.price || 0);
    const lineAmt = Math.round((qty * price) / basis);
    const qtyLabel = basis === 1000 ? `${qty}g` : `${qty} x ${price}`;
    const label = `${item.name || 'Item'}${item.variantName ? ` (${item.variantName})` : ''}`;
    lines.push(`${label.slice(0, widthChars)}\n`);
    lines.push(`${padLR(`  ${qtyLabel}`, `${currency} ${lineAmt}`)}\n`);
  }

  lines.push(`${line}\n`);
  const subVal = receipt?.subtotal != null ? Number(receipt.subtotal) : Number(receipt?.total || 0);
  const discVal = Number(receipt?.discount || 0);
  lines.push(`${padLR('Subtotal', `${currency} ${subVal.toLocaleString()}`)}\n`);
  lines.push(`${padLR('Discount', discVal > 0 ? `-${currency} ${discVal.toLocaleString()}` : `${currency} 0`)}\n`);
  if (Number(receipt?.loyaltyRedeemed || 0) > 0) {
    lines.push(`${padLR('LOYALTY REDEEMED', `-${currency} ${Number(receipt.loyaltyRedeemed).toLocaleString()}`)}\n`);
  }
  if (Number(receipt?.taxAmount || 0) > 0) {
    lines.push(`${padLR(receipt?.taxLabel || 'TAX/GST', `${currency} ${Number(receipt.taxAmount).toLocaleString()}`)}\n`);
  }
  lines.push('\x1B\x45\x01');
  lines.push(`${padLR('TOTAL', `${currency} ${Number(receipt?.total || 0).toLocaleString()}`)}\n`);
  lines.push('\x1B\x45\x00');
  if (receipt?.paidAmount != null) {
    lines.push(`${padLR('Paid', `${currency} ${Number(receipt.paidAmount).toLocaleString()}`)}\n`);
    lines.push(`${padLR('Change', `${currency} ${Number(receipt.changeReturned || 0).toLocaleString()}`)}\n`);
  }
  if (Number(receipt?.loyaltyEarned || 0) > 0) {
    lines.push(`${padLR('POINTS EARNED', `+${receipt.loyaltyEarned} pts`)}\n`);
  }
  lines.push('\x1B\x61\x01');
  lines.push('Thank you for shopping!\n');
  lines.push('Powered by DukaanZaar POS\n\n\n\n');
  lines.push('\x1D\x56\x42\x00'); // GS V 66 0 Partial cut
  if (getCashDrawerKickEnabled()) {
    lines.push('\x1B\x70\x00\x19\xFA'); // ESC p Cash drawer kick
  }

  const encoder = new TextEncoder();
  return encoder.encode(lines.join(''));
}

export function openBrowserThermalPrint({ shopName = 'DukaanZaar POS', shopPhone = '', shopAddress = '', currency = 'PKR', receipt }) {
  if (typeof window === 'undefined') return false;
  const mm = getPaperWidthMm();
  const win = window.open('', '_blank', 'width=380,height=640');
  if (!win) return false;

  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const rows = (receipt?.items || [])
    .map((item) => {
      const qty = Number(item.qty || 1);
      const basis = Math.max(1, Number(item.basis || 1));
      const price = Number(item.price || 0);
      const sub = Math.round((qty * price) / basis);
      const qtyTxt = basis === 1000 ? `${qty}g @ ${price}/kg` : `${qty} &times; ${price}`;
      return `
        <tr>
          <td colspan="2" style="padding-top:4px;font-weight:600;">${esc(item.name)}${item.variantName ? ` (${esc(item.variantName)})` : ''}</td>
        </tr>
        <tr>
          <td style="color:#444;">${qtyTxt}</td>
          <td style="text-align:right;font-weight:600;">${esc(currency)} ${sub.toLocaleString()}</td>
        </tr>`;
    })
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${esc(receipt?.id || '')}</title>
  <style>
    @page { size: ${mm}mm auto; margin: 2mm; }
    body { font-family: 'Courier New', monospace; width: ${mm - 4}mm; margin: 0 auto; font-size: 12px; color: #000; }
    .center { text-align: center; }
    .line { border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .total { display: flex; justify-content: space-between; font-weight: 800; font-size: 14px; }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size:15px;font-weight:800;">${esc(shopName)}</div>
    ${(shopAddress || receipt?.shopAddress) ? `<div style="font-size:10px;">${esc(shopAddress || receipt?.shopAddress)}</div>` : ''}
    ${(shopPhone || receipt?.shopPhone) ? `<div style="font-size:10px;">Tel: ${esc(shopPhone || receipt?.shopPhone)}</div>` : ''}
    <div style="font-size:10px;">${esc(new Date().toLocaleString())}</div>
    ${receipt?.id ? `<div style="font-size:10px;">Receipt #${esc(receipt.id)}</div>` : ''}
  </div>
  <div class="line"></div>
  <div style="display:flex;justify-content:space-between;font-weight:800;font-size:11px;margin-bottom:4px;"><span>Items</span><span>Price</span></div>
  <table>${rows}</table>
  <div class="line"></div>
  <div style="display:flex;justify-content:space-between;font-size:11px;"><span>Subtotal</span><span>${esc(currency)} ${Number(receipt?.subtotal ?? receipt?.total ?? 0).toLocaleString()}</span></div>
  <div style="display:flex;justify-content:space-between;font-size:11px;"><span>Discount</span><span>${Number(receipt?.discount || 0) > 0 ? `-${esc(currency)} ${Number(receipt.discount).toLocaleString()}` : `${esc(currency)} 0`}</span></div>
  ${Number(receipt?.loyaltyRedeemed || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:11px;"><span>Loyalty Redeemed</span><span>-${esc(currency)} ${Number(receipt.loyaltyRedeemed).toLocaleString()}</span></div>` : ''}
  ${Number(receipt?.taxAmount || 0) > 0 ? `<div style="display:flex;justify-content:space-between;font-size:11px;"><span>${esc(receipt?.taxLabel || 'GST')}</span><span>${esc(currency)} ${Number(receipt.taxAmount).toLocaleString()}</span></div>` : ''}
  <div class="total"><span>TOTAL</span><span>${esc(currency)} ${Number(receipt?.total || 0).toLocaleString()}</span></div>
  ${receipt?.paidAmount != null ? `<div style="display:flex;justify-content:space-between;font-size:11px;"><span>Cash Paid</span><span>${esc(currency)} ${Number(receipt.paidAmount).toLocaleString()}</span></div><div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;"><span>Change Returned</span><span>${esc(currency)} ${Number(receipt.changeReturned || 0).toLocaleString()}</span></div>` : ''}
  ${Number(receipt?.loyaltyEarned || 0) > 0 ? `<div style="font-size:10px;text-align:center;margin-top:2px;">Loyalty Earned: +${Number(receipt.loyaltyEarned)} pts</div>` : ''}
  <div class="line"></div>
  <div class="center" style="font-size:10px;">Thank you! Powered by DukaanZaar POS</div>
</body>
</html>`);
  win.document.close();
  setTimeout(() => win.print(), 200);
  return true;
}

export async function printReceiptSmart({ shopName = 'DukaanZaar POS', shopPhone = '', shopAddress = '', currency = 'PKR', receipt }) {
  const bytes = buildEscPosReceiptBytes({ shopName, shopPhone, shopAddress, currency, receipt });

  if (activeUsbDevice?.opened && activeUsbEndpointOut != null) {
    await activeUsbDevice.transferOut(activeUsbEndpointOut, bytes);
    return { mode: 'WEBUSB' };
  }

  if (activeSerialPort?.writable) {
    const writer = activeSerialPort.writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
    return { mode: 'WEBSERIAL' };
  }

  const opened = openBrowserThermalPrint({ shopName, shopPhone, shopAddress, currency, receipt });
  if (!opened) {
    throw new Error('Pop-up blocked. Please allow pop-ups for browser USB printing.');
  }
  return { mode: 'BROWSER_PRINT' };
}
