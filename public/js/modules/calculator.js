import { state } from '../state.js';
import { escapeHtml, formatPKR } from '../config.js';
import { switchTab } from '../ui.js';

export function initCalculatorModule() {
    renderCalculator();
}

export function renderCalculator() {
    const container = document.getElementById('calculator-module-body');
    if (!container) return;

    const addonsHtml = state.meta.addons.map(a => `
        <label style="display:flex;align-items:center;gap:0.55rem;padding:0.55rem 0.7rem;background:var(--bg-card);border:1px solid var(--border);border-radius:9px;cursor:pointer;font-size:0.78rem;">
            <input type="checkbox" class="calc-addon" value="${escapeHtml(a.id)}" style="width:auto;">
            <span style="flex:1;">${escapeHtml(a.name)}</span>
            <strong class="mono" style="color:var(--gold);font-size:0.74rem;">${formatPKR(a.price)}</strong>
        </label>
    `).join('');

    container.innerHTML = `
        <div class="field-grid">
            <div>
                <label class="field-label">Cabin Class</label>
                <select id="calc-class">
                    <option value="economy">Economy (${formatPKR(state.meta.fares.economy)} / pax)</option>
                    <option value="first">First Class (${formatPKR(state.meta.fares.firstClass)} / pax)</option>
                </select>
            </div>
            <div>
                <label class="field-label">Number of Passengers</label>
                <input type="number" id="calc-pax" min="1" max="12" value="2">
            </div>
        </div>

        <div class="section-subhead"><span>Add Optional Services</span></div>
        <div style="display:grid;gap:0.42rem;margin-bottom:0.85rem;">${addonsHtml}</div>

        <div>
            <label class="field-label">Promo Code (optional)</label>
            <input type="text" id="calc-promo" placeholder="SKY10 / FIRST15 / WELCOME500" style="text-transform:uppercase;font-family:var(--font-mono);">
        </div>

        <div class="summary-box" id="calc-output"></div>

        <button type="button" id="calc-book-btn" class="btn primary-btn">
            Proceed to Seat Map →
        </button>
    `;

    const recompute = () => {
        const cls = container.querySelector('#calc-class').value;
        const pax = Math.max(1, Math.min(12, parseInt(container.querySelector('#calc-pax').value, 10) || 1));
        const unitFare = cls === 'first' ? state.meta.fares.firstClass : state.meta.fares.economy;
        const seatSub = unitFare * pax;
        const base = Math.round(seatSub * (1 - state.meta.fares.taxRateIncluded));
        const tax = seatSub - base;

        const checkedIds = [...container.querySelectorAll('.calc-addon:checked')].map(c => c.value);
        const addonsTotal = state.meta.addons
            .filter(a => checkedIds.includes(a.id))
            .reduce((s, a) => s + a.price * pax, 0);

        const promo = container.querySelector('#calc-promo').value.trim().toUpperCase();
        let disc = 0;
        let note = '';
        if (promo === 'SKY10') disc = Math.round(seatSub * 0.1);
        else if (promo === 'FIRST15') {
            if (cls === 'first') disc = Math.round(seatSub * 0.15);
            else note = 'FIRST15 applies to First Class only.';
        } else if (promo === 'WELCOME500') disc = Math.min(500, seatSub);
        else if (promo) note = 'Unknown promo code.';

        const total = Math.max(0, seatSub + addonsTotal - disc);
        const perPax = Math.round(total / pax);

        container.querySelector('#calc-output').innerHTML = `
            <div class="summary-line"><span>Base Fare (${pax} × ${formatPKR(Math.round(unitFare * (1 - state.meta.fares.taxRateIncluded)))})</span><strong>${formatPKR(base)}</strong></div>
            <div class="summary-line muted"><span>Airport Tax & Fuel (12% included)</span><span>${formatPKR(tax)}</span></div>
            <div class="summary-line"><span>Selected Extras</span><strong>${formatPKR(addonsTotal)}</strong></div>
            ${disc ? `<div class="summary-line discount"><span>Promo (${escapeHtml(promo)})</span><strong>− ${formatPKR(disc)}</strong></div>` : ''}
            ${note ? `<div style="font-size:0.7rem;color:var(--gold);margin-top:0.25rem;">${escapeHtml(note)}</div>` : ''}
            <div class="summary-total">
                <span>Estimated Total (${formatPKR(perPax)} / pax)</span>
                <strong>${formatPKR(total, 2)}</strong>
            </div>
        `;
    };

    container.querySelectorAll('input, select').forEach(el => {
        el.addEventListener('input', recompute);
        el.addEventListener('change', recompute);
    });
    container.querySelector('#calc-book-btn').addEventListener('click', () => switchTab('book-tab'));
    recompute();
}
