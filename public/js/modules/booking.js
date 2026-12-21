import { state, getActiveFlight } from '../state.js';
import { escapeHtml, formatPKR, seatPosition, seatClassName } from '../config.js';
import { renderCabin } from '../seatMap.js';
import { showReceiptModal, buildBoardingPassesHtml } from '../receipt.js';
import { launchConfetti, showToast } from '../ui.js';

let onAfterBook = () => {};

export function initBookingModule(cb) {
    onAfterBook = cb || (() => {});
    renderBookingPanel();
}

export function renderBookingPanel() {
    const container = document.getElementById('booking-module-body');
    if (!container) return;

    // Update stepper state
    const s1 = document.getElementById('step-ind-1');
    const s2 = document.getElementById('step-ind-2');
    const s3 = document.getElementById('step-ind-3');
    if (s1 && s2 && s3) {
        s1.className = 'step-item' + (state.bookingStep === 1 ? ' active' : state.bookingStep > 1 ? ' done' : '');
        s2.className = 'step-item' + (state.bookingStep === 2 ? ' active' : state.bookingStep > 2 ? ' done' : '');
        s3.className = 'step-item' + (state.bookingStep === 3 ? ' active done' : '');
    }

    if (state.bookingStep === 3 && state.lastReceipt) {
        renderIssuedView(container);
        return;
    }

    if (state.selectedSeats.length === 0) {
        state.bookingStep = 1;
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">💺</div>
                <h4>Click any seat on the Airbus A320 map</h4>
                <p>Choose First Class (Rows 1–2) or Economy (Rows 3–10). Hover over a seat to inspect legroom, window/aisle position, and fare — or hit <strong>Auto-Pick</strong>.</p>
            </div>
        `;
        return;
    }

    if (state.bookingStep === 1) {
        renderStep1Seats(container);
    } else {
        renderStep2Checkout(container);
    }
}

function localTotals() {
    const pax = state.selectedSeats.length;
    const seatSubtotal = state.selectedSeats.reduce((s, x) => s + x.fare, 0);
    const addonsTotal = state.meta.addons
        .filter(a => state.selectedAddons.includes(a.id))
        .reduce((s, a) => s + a.price * (a.per === 'passenger' ? pax : 1), 0);

    let discount = 0;
    let appliedLabel = null;
    if (state.appliedQuote && state.appliedQuote.appliedPromo) {
        discount = state.appliedQuote.discount;
        appliedLabel = state.appliedQuote.appliedPromo.code;
    }
    const baseFare = Math.round(seatSubtotal * (1 - state.meta.fares.taxRateIncluded));
    const tax = seatSubtotal - baseFare;
    return {
        pax,
        seatSubtotal,
        baseFare,
        tax,
        addonsTotal,
        discount,
        appliedLabel,
        grandTotal: Math.max(0, seatSubtotal + addonsTotal - discount)
    };
}

function renderStep1Seats(container) {
    const totals = localTotals();
    const cards = state.selectedSeats.map((s, idx) => {
        const isFirst = s.row < state.meta.aircraft.firstClassRows;
        return `
            <div class="passenger-card">
                <div class="passenger-card-head">
                    <span class="seat-tag ${isFirst ? 'first' : ''}">
                        Seat ${escapeHtml(s.label)} • ${seatClassName(s.row, state.meta.aircraft.firstClassRows)} • ${seatPosition(s.col)}
                    </span>
                    <div style="display:flex;align-items:center;gap:0.5rem;">
                        <span class="mono" style="font-size:0.74rem;font-weight:700;color:var(--gold);">${formatPKR(s.fare)}</span>
                        <button type="button" class="remove-seat-btn" data-remove-idx="${idx}" title="Remove seat">✕</button>
                    </div>
                </div>
                <input
                    type="text"
                    class="pax-name-input"
                    data-idx="${idx}"
                    value="${escapeHtml(s.name || '')}"
                    placeholder="Passenger ${idx + 1} full name (as on ID/Passport)"
                    maxlength="80"
                    autocomplete="name"
                >
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="section-subhead" style="margin-top:0;">
            <span>Selected Passengers (${state.selectedSeats.length})</span>
            <span class="mono" style="color:var(--sky);">${getActiveFlight().code}</span>
        </div>
        ${cards}
        <div class="summary-box">
            <div class="summary-line"><span>Base Seat Fare (${totals.pax} pax)</span><strong>${formatPKR(totals.baseFare)}</strong></div>
            <div class="summary-line muted"><span>Airport Tax & Fuel (12% included)</span><span>${formatPKR(totals.tax)}</span></div>
            <div class="summary-total">
                <span>Seat Subtotal</span>
                <strong>${formatPKR(totals.seatSubtotal, 2)}</strong>
            </div>
        </div>
        <button type="button" id="to-step-2-btn" class="btn primary-btn">
            Continue to Extras & Receipt →
        </button>
    `;

    container.querySelectorAll('.pax-name-input').forEach(inp => {
        inp.addEventListener('input', () => {
            state.selectedSeats[Number(inp.dataset.idx)].name = inp.value;
        });
    });

    container.querySelectorAll('.remove-seat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.selectedSeats.splice(Number(btn.dataset.removeIdx), 1);
            state.appliedQuote = null;
            renderCabin();
            renderBookingPanel();
        });
    });

    container.querySelector('#to-step-2-btn').addEventListener('click', () => {
        for (let i = 0; i < state.selectedSeats.length; i++) {
            const name = (state.selectedSeats[i].name || '').trim();
            if (name.length < 2) {
                showToast(`Please enter full name for <strong>Seat ${state.selectedSeats[i].label}</strong>.`, 'warn');
                const target = container.querySelector(`.pax-name-input[data-idx="${i}"]`);
                if (target) target.focus();
                return;
            }
        }
        state.bookingStep = 2;
        refreshServerQuote(false).then(() => renderBookingPanel());
    });
}

function renderStep2Checkout(container) {
    const totals = localTotals();
    const addonsHtml = state.meta.addons.map(a => {
        const active = state.selectedAddons.includes(a.id);
        return `
            <button type="button" class="addon-card ${active ? 'selected' : ''}" data-addon="${a.id}">
                <div class="addon-top">
                    <span>${escapeHtml(a.name)}</span>
                    <span>${active ? '✓' : '+'}</span>
                </div>
                <span class="addon-desc">${escapeHtml(a.desc)}</span>
                <span class="addon-price">${formatPKR(a.price)} / pax</span>
            </button>
        `;
    }).join('');

    const promoChips = (state.meta.promoHints || []).map(h =>
        `<button type="button" class="promo-hint-chip" data-code="${escapeHtml(h.code)}">${escapeHtml(h.code)} • ${escapeHtml(h.label)}</button>`
    ).join('');

    container.innerHTML = `
        <div class="section-subhead" style="margin-top:0;">
            <span>Optional Travel Extras</span>
            <span style="font-size:0.66rem;color:var(--text-muted);">Per passenger</span>
        </div>
        <div class="addons-grid">${addonsHtml}</div>

        <div class="section-subhead"><span>Contact & E-Ticket Delivery</span></div>
        <div class="field-grid">
            <div>
                <label class="field-label">Email (for receipt)</label>
                <input type="email" id="contact-email" placeholder="passenger@email.com" value="${escapeHtml(state.contact.email)}">
            </div>
            <div>
                <label class="field-label">Phone Number</label>
                <input type="tel" id="contact-phone" placeholder="+92 300 1234567" value="${escapeHtml(state.contact.phone)}">
            </div>
            <div>
                <label class="field-label">Travel Date</label>
                <input type="date" id="contact-date" value="${escapeHtml(state.contact.travelDate)}">
            </div>
            <div>
                <label class="field-label">Payment Method</label>
                <select id="contact-payment">
                    <option value="Card •••• 4242" ${state.contact.paymentMethod === 'Card •••• 4242' ? 'selected' : ''}>Visa / Mastercard (•••• 4242)</option>
                    <option value="Bank Transfer" ${state.contact.paymentMethod === 'Bank Transfer' ? 'selected' : ''}>Instant Bank Transfer</option>
                    <option value="Corporate Account" ${state.contact.paymentMethod === 'Corporate Account' ? 'selected' : ''}>Corporate Invoice Account</option>
                    <option value="Apple / Google Pay" ${state.contact.paymentMethod === 'Apple / Google Pay' ? 'selected' : ''}>Digital Wallet Pay</option>
                </select>
            </div>
        </div>

        <div class="section-subhead"><span>Promo Code</span></div>
        <div class="promo-row">
            <input type="text" id="promo-input" placeholder="e.g. SKY10" value="${escapeHtml(state.promoCode)}">
            <button type="button" id="apply-promo-btn" class="btn secondary-btn">Apply</button>
        </div>
        <div class="promo-hints">${promoChips}</div>

        <div class="summary-box">
            <div class="summary-line"><span>Seats (${totals.pax} pax)</span><strong>${formatPKR(totals.seatSubtotal)}</strong></div>
            <div class="summary-line muted"><span>Includes Airport Tax & Fuel (12%)</span><span>${formatPKR(totals.tax)}</span></div>
            ${totals.addonsTotal ? `<div class="summary-line"><span>Travel Extras</span><strong>${formatPKR(totals.addonsTotal)}</strong></div>` : ''}
            ${totals.discount ? `<div class="summary-line discount"><span>Promo (${escapeHtml(totals.appliedLabel)})</span><strong>− ${formatPKR(totals.discount)}</strong></div>` : ''}
            <div class="summary-total">
                <span>Grand Total</span>
                <strong>${formatPKR(totals.grandTotal, 2)}</strong>
            </div>
        </div>

        <div class="btn-row">
            <button type="button" id="back-step-1-btn" class="btn secondary-btn">← Back</button>
            <button type="button" id="confirm-booking-btn" class="btn gold-btn">Confirm & Issue Receipt ✓</button>
        </div>
    `;

    container.querySelectorAll('.addon-card').forEach(btn => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.addon;
            const i = state.selectedAddons.indexOf(id);
            if (i > -1) state.selectedAddons.splice(i, 1);
            else state.selectedAddons.push(id);
            await refreshServerQuote(false);
            renderBookingPanel();
        });
    });

    container.querySelector('#contact-email').addEventListener('input', e => state.contact.email = e.target.value);
    container.querySelector('#contact-phone').addEventListener('input', e => state.contact.phone = e.target.value);
    container.querySelector('#contact-date').addEventListener('change', e => state.contact.travelDate = e.target.value);
    container.querySelector('#contact-payment').addEventListener('change', e => state.contact.paymentMethod = e.target.value);
    container.querySelector('#promo-input').addEventListener('input', e => state.promoCode = e.target.value.toUpperCase());

    container.querySelectorAll('.promo-hint-chip').forEach(chip => {
        chip.addEventListener('click', async () => {
            state.promoCode = chip.dataset.code;
            await refreshServerQuote(true);
            renderBookingPanel();
        });
    });

    container.querySelector('#apply-promo-btn').addEventListener('click', async () => {
        await refreshServerQuote(true);
        renderBookingPanel();
    });

    container.querySelector('#back-step-1-btn').addEventListener('click', () => {
        state.bookingStep = 1;
        renderBookingPanel();
    });

    container.querySelector('#confirm-booking-btn').addEventListener('click', submitBooking);
}

async function refreshServerQuote(notify = false) {
    try {
        const res = await fetch('/api/quote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                seats: state.selectedSeats.map(s => ({ row: s.row, col: s.col })),
                addons: state.selectedAddons,
                promoCode: state.promoCode
            })
        });
        const data = await res.json();
        if (!res.ok) return;
        state.appliedQuote = data.pricing;
        if (notify) {
            if (data.promoError) showToast(data.promoError, 'warn');
            else if (data.pricing.appliedPromo) showToast(`Promo <strong>${data.pricing.appliedPromo.code}</strong> applied (−${formatPKR(data.pricing.discount)})!`, 'success');
        }
    } catch {
        // fallback gracefully to client calculation
    }
}

async function submitBooking() {
    const btn = document.getElementById('confirm-booking-btn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Issuing E-Tickets...';
    }

    try {
        const payload = {
            passengers: state.selectedSeats.map(s => ({
                name: s.name.trim(),
                row: s.row,
                col: s.col
            })),
            addons: state.selectedAddons,
            promoCode: state.promoCode,
            flightCode: state.activeFlightCode,
            contact: {
                email: state.contact.email,
                phone: state.contact.phone,
                travelDate: state.contact.travelDate
            },
            paymentMethod: state.contact.paymentMethod
        };

        const res = await fetch('/api/book', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            showToast(data.error || 'Booking failed.', 'error', 4800);
            if (res.status === 409) await onAfterBook();
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Confirm & Issue Receipt ✓';
            }
            return;
        }

        state.lastReceipt = data.receipt;
        state.selectedSeats = [];
        state.selectedAddons = [];
        state.promoCode = '';
        state.appliedQuote = null;
        state.bookingStep = 3;

        launchConfetti(32);
        showToast(`Confirmed! PNR <strong>${data.bookingID}</strong> — ${data.tickets.length} seat(s) issued.`, 'success', 4500);

        await onAfterBook();
        renderBookingPanel();
        showReceiptModal(data.receipt, 'invoice');
    } catch {
        showToast('Network error — ensure the server is running.', 'error');
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Confirm & Issue Receipt ✓';
        }
    }
}

function renderIssuedView(container) {
    const r = state.lastReceipt;
    container.innerHTML = `
        <div class="booking-success-banner">
            <div>
                <h4>✓ Booking Confirmed — ${escapeHtml(r.bookingID)}</h4>
                <small>Invoice ${escapeHtml(r.receiptNo)} • Total Paid: <strong>${formatPKR(r.pricing.grandTotal, 2)}</strong></small>
            </div>
            <button type="button" id="open-issued-receipt-btn" class="btn primary-btn" style="width:auto;">
                🧾 View Full Invoice
            </button>
        </div>
        ${buildBoardingPassesHtml(r)}
        <button type="button" id="book-more-btn" class="btn secondary-btn" style="width:100%;">
            + Book Another Reservation
        </button>
    `;

    container.querySelector('#open-issued-receipt-btn').addEventListener('click', () => {
        showReceiptModal(r, 'invoice');
    });
    container.querySelector('#book-more-btn').addEventListener('click', () => {
        state.bookingStep = 1;
        state.lastReceipt = null;
        renderBookingPanel();
    });
}
