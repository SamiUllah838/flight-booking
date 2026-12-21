import { escapeHtml, formatDateTime, formatPKR } from './config.js';
import { openModal, showToast } from './ui.js';

// Deterministic hash for SVG QR & Barcode visualization
function seedHash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function generateQrSvg(payload, size = 86) {
    const cells = 21;
    const cellSize = size / cells;
    let seed = seedHash(payload || 'SKYLINE');
    const nextBit = () => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return (seed >>> 0) % 2 === 0;
    };

    const isFinder = (r, c) =>
        (r < 7 && c < 7) ||
        (r < 7 && c >= cells - 7) ||
        (r >= cells - 7 && c < 7);

    const drawFinder = (ox, oy) => {
        const parts = [];
        parts.push(`<rect x="${ox * cellSize}" y="${oy * cellSize}" width="${7 * cellSize}" height="${7 * cellSize}" fill="#0f172a"/>`);
        parts.push(`<rect x="${(ox + 1) * cellSize}" y="${(oy + 1) * cellSize}" width="${5 * cellSize}" height="${5 * cellSize}" fill="#fff"/>`);
        parts.push(`<rect x="${(ox + 2) * cellSize}" y="${(oy + 2) * cellSize}" width="${3 * cellSize}" height="${3 * cellSize}" fill="#0f172a"/>`);
        return parts.join('');
    };

    const rects = [
        drawFinder(0, 0),
        drawFinder(cells - 7, 0),
        drawFinder(0, cells - 7)
    ];

    for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
            if (isFinder(r, c)) continue;
            // Timing pattern lines
            if (r === 6 && c >= 8 && c <= cells - 9) {
                if (c % 2 === 0) rects.push(`<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0f172a"/>`);
                continue;
            }
            if (c === 6 && r >= 8 && r <= cells - 9) {
                if (r % 2 === 0) rects.push(`<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0f172a"/>`);
                continue;
            }
            if (nextBit()) {
                rects.push(`<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize + 0.15}" height="${cellSize + 0.15}" fill="#0f172a"/>`);
            }
        }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/>${rects.join('')}</svg>`;
}

function generateBarcodeSvg(text, width = 160, height = 38) {
    let seed = seedHash(text || 'SL402');
    const bars = [];
    let x = 2;
    while (x < width - 6) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const w = 1 + (seed % 3);
        const gap = 1 + ((seed >>> 4) % 2);
        bars.push(`<rect x="${x}" y="2" width="${w}" height="${height - 4}" fill="#0f172a"/>`);
        x += w + gap;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" class="bp-barcode" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><rect width="${width}" height="${height}" fill="#fff" rx="3"/>${bars.join('')}</svg>`;
}

export function buildInvoiceHtml(receipt) {
    const f = receipt.flight;
    const p = receipt.pricing;
    const issued = formatDateTime(receipt.issuedAt);
    const qrSvg = generateQrSvg(receipt.qrPayload, 88);

    const passengerRows = receipt.tickets.map(t => `
        <tr>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td class="mono">${escapeHtml(t.seat)}</td>
            <td>${escapeHtml(t.position)}</td>
            <td>${escapeHtml(t.seatClass)}${t.isExitRow ? ' (Exit)' : ''}</td>
            <td>${escapeHtml(t.baggage)}</td>
            <td class="num">${formatPKR(t.fare)}</td>
        </tr>
    `).join('');

    const addonLines = (p.selectedAddons || []).map(a => `
        <div class="inv-total-line">
            <span>${escapeHtml(a.name)} × ${a.qty}</span>
            <span class="val">${formatPKR(a.lineTotal)}</span>
        </div>
    `).join('');

    const discountLine = p.appliedPromo ? `
        <div class="inv-total-line disc">
            <span>Promo (${escapeHtml(p.appliedPromo.code)})</span>
            <span class="val">− ${formatPKR(p.discount)}</span>
        </div>
    ` : '';

    return `
    <div class="invoice-sheet" id="printable-invoice">
        <div class="inv-header">
            <div class="inv-brand">
                <div class="inv-logo">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.2-1.1.7l-.4.9 6.6 3.5-2.6 2.6-2.4-.5-.7.7 2.6 2 2 2.6.7-.7-.5-2.4 2.6-2.6 3.5 6.6.9-.4c.5-.2.8-.6.7-1.1Z"/>
                    </svg>
                </div>
                <div>
                    <h3>${escapeHtml(receipt.aircraft.legalName)}</h3>
                    <small>${escapeHtml(receipt.aircraft.model)} • Reg: ${escapeHtml(receipt.aircraft.registration)} • ${escapeHtml(receipt.aircraft.ntn)}</small>
                </div>
            </div>
            <div class="inv-meta">
                <div class="inv-title">Official E-Ticket & Tax Invoice</div>
                <div class="inv-no">${escapeHtml(receipt.receiptNo)}</div>
                <span class="inv-paid-stamp">● ${escapeHtml(receipt.status)} • ${escapeHtml(receipt.paymentStatus)}</span>
            </div>
        </div>

        <div class="inv-grid">
            <div><small>Booking PNR</small><strong>${escapeHtml(receipt.bookingID)}</strong></div>
            <div><small>Flight No.</small><strong>${escapeHtml(f.code)}</strong></div>
            <div><small>Travel Date</small><strong>${escapeHtml(receipt.contact?.travelDate || '—')}</strong></div>
            <div><small>Payment Ref</small><strong>${escapeHtml(receipt.paymentRef)}</strong></div>
        </div>

        <div class="inv-route-strip">
            <div>
                <div class="iata">${escapeHtml(f.from)}</div>
                <div class="city">${escapeHtml(f.fromCity)} • Dep ${escapeHtml(f.departure)}</div>
            </div>
            <div class="mid">
                <div>✈ ${escapeHtml(f.duration)} • ${escapeHtml(f.distance)}</div>
                <div style="opacity:.75;margin-top:2px;">Gate ${escapeHtml(f.gate)} • Boarding ${escapeHtml(f.boarding)}</div>
            </div>
            <div style="text-align:right;">
                <div class="iata">${escapeHtml(f.to)}</div>
                <div class="city">${escapeHtml(f.toCity)} • Arr ${escapeHtml(f.arrival)}</div>
            </div>
        </div>

        <table class="inv-table">
            <thead>
                <tr>
                    <th>Passenger</th>
                    <th>Seat</th>
                    <th>Position</th>
                    <th>Cabin</th>
                    <th>Baggage</th>
                    <th class="num">Fare (PKR)</th>
                </tr>
            </thead>
            <tbody>${passengerRows}</tbody>
        </table>

        <div class="inv-footer-grid">
            <div class="inv-qr-block">
                ${qrSvg}
                <div class="inv-notes">
                    <strong>Digital Verification Code: ${escapeHtml(receipt.verificationCode)}</strong><br>
                    Issued: ${escapeHtml(issued)}<br>
                    Method: ${escapeHtml(receipt.paymentMethod)}<br>
                    ${receipt.contact?.email ? `Email: ${escapeHtml(receipt.contact.email)}<br>` : ''}
                    ${receipt.contact?.phone ? `Phone: ${escapeHtml(receipt.contact.phone)}<br>` : ''}
                    Please arrive at Gate ${escapeHtml(f.gate)} at least 45 min prior to departure with valid photo ID.
                </div>
            </div>

            <div class="inv-totals">
                <div class="inv-total-line">
                    <span>Base Fare (${p.passengerCount} pax)</span>
                    <span class="val">${formatPKR(p.baseSubtotal)}</span>
                </div>
                <div class="inv-total-line">
                    <span>Airport Tax & Fuel (${p.taxRatePercent}% incl.)</span>
                    <span class="val">${formatPKR(p.taxAndFuelTotal)}</span>
                </div>
                ${addonLines}
                ${discountLine}
                <div class="inv-grand">
                    <span>Total Paid</span>
                    <span>${formatPKR(p.grandTotal, 2)}</span>
                </div>
            </div>
        </div>

        <div class="inv-legal">
            <span>Cancellation Policy: 20% fee applies; 80% refunded to original payment method.</span>
            <span>This is a computer-generated e-ticket invoice — no signature required.</span>
        </div>
    </div>`;
}

export function buildBoardingPassesHtml(receipt) {
    const f = receipt.flight;
    return receipt.tickets.map((t, idx) => {
        const isFirst = t.seatClass === 'First Class';
        const seq = String(idx + 1).padStart(3, '0');
        const barcode = generateBarcodeSvg(`${receipt.bookingID}-${t.seat}-${seq}`, 165, 42);
        return `
        <div class="boarding-pass-card ${isFirst ? 'first' : ''}">
            <div class="bp-main">
                <div class="bp-band">
                    <strong>✈ SKYLINE AVIATION • ${isFirst ? 'FIRST CLASS' : 'ECONOMY'}</strong>
                    <span>BOARDING PASS</span>
                </div>
                <div class="bp-body">
                    <div class="bp-route">
                        <div>
                            <div class="bp-iata">${escapeHtml(f.from)}</div>
                            <div class="bp-city">${escapeHtml(f.fromCity)}</div>
                        </div>
                        <div class="bp-route-line"><span>✈</span></div>
                        <div style="text-align:right;">
                            <div class="bp-iata">${escapeHtml(f.to)}</div>
                            <div class="bp-city">${escapeHtml(f.toCity)}</div>
                        </div>
                    </div>
                    <div class="bp-fields">
                        <div style="grid-column: span 2;">
                            <small>Passenger</small>
                            <strong>${escapeHtml(t.name.toUpperCase())}</strong>
                        </div>
                        <div><small>Flight</small><strong>${escapeHtml(f.code)}</strong></div>
                        <div><small>Date</small><strong>${escapeHtml(receipt.contact?.travelDate || '—')}</strong></div>
                        <div><small>Gate</small><strong>${escapeHtml(f.gate)}</strong></div>
                        <div><small>Boarding</small><strong>${escapeHtml(f.boarding)}</strong></div>
                        <div><small>Group</small><strong>${escapeHtml(t.boardingGroup)}</strong></div>
                        <div><small>Seat</small><strong class="bp-seat-highlight">${escapeHtml(t.seat)}</strong></div>
                    </div>
                </div>
            </div>
            <div class="bp-stub">
                <div>
                    <div class="bp-stub-seat">
                        <small>SEAT • ${escapeHtml(f.code)}</small>
                        <strong>${escapeHtml(t.seat)}</strong>
                    </div>
                    <div style="margin-top:0.5rem;font-size:0.7rem;color:#334155;">
                        <div><strong>${escapeHtml(t.name.slice(0, 18))}</strong></div>
                        <div class="mono" style="font-size:0.64rem;color:#64748b;">PNR: ${escapeHtml(receipt.bookingID)} • SEQ ${seq}</div>
                        <div style="font-size:0.64rem;color:#64748b;">${escapeHtml(t.position)} • ${escapeHtml(t.baggage)}</div>
                    </div>
                </div>
                ${barcode}
            </div>
        </div>`;
    }).join('');
}

let activeReceipt = null;

export function showReceiptModal(receipt, initialTab = 'invoice') {
    activeReceipt = receipt;
    const invoicePane = document.getElementById('receipt-invoice-pane');
    const passPane = document.getElementById('receipt-passes-pane');
    if (invoicePane) invoicePane.innerHTML = buildInvoiceHtml(receipt);
    if (passPane) passPane.innerHTML = buildBoardingPassesHtml(receipt);

    setReceiptTab(initialTab);
    openModal('receipt-modal');
}

function setReceiptTab(tab) {
    document.querySelectorAll('.receipt-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.rtab === tab);
    });
    const inv = document.getElementById('receipt-invoice-pane');
    const pass = document.getElementById('receipt-passes-pane');
    if (inv) inv.style.display = tab === 'invoice' ? 'block' : 'none';
    if (pass) pass.style.display = tab === 'passes' ? 'block' : 'none';
}

export function downloadReceiptFile(receipt = activeReceipt) {
    if (!receipt) return;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>SkyLine Receipt ${escapeHtml(receipt.bookingID)}</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; background:#f1f5f9; padding:28px; color:#0f172a; max-width:860px; margin:0 auto; }
  .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
  .invoice-sheet { background:#fff; border-radius:14px; padding:28px; border:1px solid #e2e8f0; margin-bottom:22px; }
  .inv-header { display:flex; justify-content:space-between; border-bottom:2px solid #0f172a; padding-bottom:14px; margin-bottom:16px; }
  .inv-brand { display:flex; gap:12px; align-items:center; }
  .inv-logo { width:40px; height:40px; background:#0369a1; color:#fff; border-radius:10px; display:grid; place-items:center; }
  .inv-brand h3 { margin:0; } .inv-meta { text-align:right; }
  .inv-title { font-size:11px; color:#0284c7; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
  .inv-paid-stamp { display:inline-block; background:#dcfce7; color:#166534; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:800; margin-top:4px; }
  .inv-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-bottom:14px; }
  .inv-grid small { display:block; color:#64748b; font-size:10px; text-transform:uppercase; }
  .inv-route-strip { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; background:#0f172a; color:#fff; padding:14px 18px; border-radius:10px; margin-bottom:14px; }
  .iata { font-size:24px; font-weight:800; font-family:monospace; } .city { font-size:11px; color:#cbd5e1; } .mid { text-align:center; font-size:11px; color:#7dd3fc; }
  table { width:100%; border-collapse:collapse; margin-bottom:16px; font-size:12px; }
  th, td { padding:9px; border-bottom:1px solid #e2e8f0; text-align:left; } th { background:#f1f5f9; } .num { text-align:right; font-family:monospace; }
  .inv-footer-grid { display:grid; grid-template-columns:1fr 270px; gap:14px; }
  .inv-qr-block { display:flex; gap:12px; align-items:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px; font-size:11px; color:#475569; }
  .inv-totals { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; }
  .inv-total-line { display:flex; justify-content:space-between; font-size:12px; padding:3px 0; }
  .inv-total-line.disc { color:#15803d; }
  .inv-grand { display:flex; justify-content:space-between; border-top:2px solid #0f172a; margin-top:8px; padding-top:8px; font-weight:800; font-size:15px; }
  .inv-legal { margin-top:16px; padding-top:10px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; font-size:10px; color:#64748b; }
  .boarding-pass-card { display:grid; grid-template-columns:1fr 190px; background:#fff; border:1px solid #cbd5e1; border-radius:14px; overflow:hidden; margin-bottom:16px; page-break-inside:avoid; }
  .bp-band { background:linear-gradient(135deg,#0f172a,#0284c7); color:#fff; padding:10px 16px; display:flex; justify-content:space-between; font-size:12px; }
  .boarding-pass-card.first .bp-band { background:linear-gradient(135deg,#1c1304,#d97706); }
  .bp-body { padding:14px 16px; }
  .bp-route { display:flex; align-items:center; gap:16px; margin-bottom:12px; }
  .bp-iata { font-size:28px; font-weight:800; font-family:monospace; }
  .bp-city { font-size:11px; color:#64748b; }
  .bp-route-line { flex:1; border-top:2px dashed #cbd5e1; text-align:center; } .bp-route-line span { background:#fff; padding:0 6px; position:relative; top:-10px; color:#0284c7; }
  .bp-fields { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }
  .bp-fields small { display:block; font-size:9px; color:#64748b; text-transform:uppercase; } .bp-fields strong { font-family:monospace; font-size:13px; }
  .bp-stub { border-left:2px dashed #cbd5e1; padding:14px; background:#f8fafc; display:flex; flex-direction:column; justify-content:space-between; }
  .bp-stub-seat { background:#0f172a; color:#fff; text-align:center; padding:6px; border-radius:8px; }
  .bp-stub-seat strong { font-size:22px; font-family:monospace; display:block; }
  .bp-barcode { width:100%; height:40px; }
</style>
</head>
<body>
${buildInvoiceHtml(receipt)}
${buildBoardingPassesHtml(receipt)}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SkyLine-Receipt-${receipt.bookingID}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded receipt for <strong>${receipt.bookingID}</strong>`, 'success');
}

export async function copyReceiptSummary(receipt = activeReceipt) {
    if (!receipt) return;
    const f = receipt.flight;
    const lines = [
        `SKYLINE AVIATION — OFFICIAL E-TICKET`,
        `Booking PNR: ${receipt.bookingID} | Invoice: ${receipt.receiptNo}`,
        `Flight: ${f.code} (${f.from} → ${f.to}) • ${receipt.contact?.travelDate || ''}`,
        `Dep: ${f.departure} | Arr: ${f.arrival} | Gate: ${f.gate} | Boarding: ${f.boarding}`,
        `--- Passengers ---`,
        ...receipt.tickets.map(t => `• ${t.name} — Seat ${t.seat} (${t.seatClass}, ${t.position}) — ${formatPKR(t.fare)}`),
        `Total Paid: ${formatPKR(receipt.pricing.grandTotal, 2)} (${receipt.paymentStatus})`,
        `Verify Code: ${receipt.verificationCode}`
    ];
    try {
        await navigator.clipboard.writeText(lines.join('\n'));
        showToast('Booking confirmation copied to clipboard!', 'success');
    } catch {
        showToast('Could not access clipboard.', 'warn');
    }
}

export function initReceiptModal() {
    document.querySelectorAll('.receipt-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => setReceiptTab(btn.dataset.rtab));
    });
    const printBtn = document.getElementById('receipt-print-btn');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    const dlBtn = document.getElementById('receipt-download-btn');
    if (dlBtn) dlBtn.addEventListener('click', () => downloadReceiptFile());

    const copyBtn = document.getElementById('receipt-copy-btn');
    if (copyBtn) copyBtn.addEventListener('click', () => copyReceiptSummary());
}
