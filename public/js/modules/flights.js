import { state, getActiveFlight } from '../state.js';
import { escapeHtml } from '../config.js';
import { showToast, switchTab } from '../ui.js';

let onFlightChange = () => {};

export function initFlightsModule(cb) {
    onFlightChange = cb || (() => {});
    renderFlightRibbon();
    renderFlightsTab();
}

export function renderFlightRibbon() {
    const pills = document.getElementById('flight-pills-container');
    const tickerFrom = document.getElementById('ticker-from');
    const tickerTo = document.getElementById('ticker-to');
    const tickerCode = document.getElementById('ticker-code');

    const active = getActiveFlight();
    if (tickerFrom) tickerFrom.textContent = active.from;
    if (tickerTo) tickerTo.textContent = active.to;
    if (tickerCode) tickerCode.textContent = active.code;

    if (!pills) return;
    pills.innerHTML = state.meta.flights.map(f => `
        <button type="button" class="flight-pill ${f.code === state.activeFlightCode ? 'active' : ''}" data-flight="${escapeHtml(f.code)}">
            <strong>${escapeHtml(f.code)}</strong>
            <span>${escapeHtml(f.from)} → ${escapeHtml(f.to)}</span>
            <small style="color:var(--text-muted);">${escapeHtml(f.departure)}</small>
        </button>
    `).join('');

    pills.querySelectorAll('.flight-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            state.activeFlightCode = btn.dataset.flight;
            renderFlightRibbon();
            renderFlightsTab();
            onFlightChange();
            showToast(`Active flight set to <strong>${escapeHtml(btn.dataset.flight)}</strong> (${getActiveFlight().from} → ${getActiveFlight().to})`, 'info', 2200);
        });
    });
}

export function renderFlightsTab() {
    const container = document.getElementById('flights-module-body');
    if (!container) return;

    const ac = state.meta.aircraft;
    const cards = state.meta.flights.map(f => {
        const isActive = f.code === state.activeFlightCode;
        return `
            <div class="flight-card ${isActive ? 'active' : ''}">
                <div class="flight-card-head">
                    <div>
                        <strong class="mono" style="color:var(--sky);font-size:0.9rem;">${escapeHtml(f.code)}</strong>
                        <span style="color:var(--text-muted);font-size:0.74rem;margin-left:0.4rem;">Gate ${escapeHtml(f.gate)} • Boarding ${escapeHtml(f.boarding)}</span>
                    </div>
                    <span class="status-badge">● ${escapeHtml(f.status)}</span>
                </div>
                <div class="flight-arc-row">
                    <div class="airport-big">
                        <strong>${escapeHtml(f.from)}</strong>
                        <small>${escapeHtml(f.fromCity)} • ${escapeHtml(f.departure)}</small>
                    </div>
                    <div class="arc-middle">
                        <small>${escapeHtml(f.duration)} • ${escapeHtml(f.distance)}</small>
                        <div class="arc-line"></div>
                    </div>
                    <div class="airport-big" style="text-align:right;">
                        <strong>${escapeHtml(f.to)}</strong>
                        <small>${escapeHtml(f.toCity)} • ${escapeHtml(f.arrival)}</small>
                    </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                    <small style="color:var(--text-muted);font-size:0.7rem;">${escapeHtml(f.fromAirport)} → ${escapeHtml(f.toAirport)}</small>
                    <button type="button" class="btn ${isActive ? 'success-btn' : 'secondary-btn'} btn-xs" data-select-flight="${escapeHtml(f.code)}">
                        ${isActive ? '✓ Selected' : 'Select Route'}
                    </button>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        ${cards}
        <div class="section-subhead"><span>Aircraft Fleet Specifications</span></div>
        <div class="specs-grid">
            <div class="spec-tile"><small>Aircraft Model</small><strong>${escapeHtml(ac.model)}</strong></div>
            <div class="spec-tile"><small>Tail Registration</small><strong>${escapeHtml(ac.registration)}</strong></div>
            <div class="spec-tile"><small>Cruise Speed</small><strong>${escapeHtml(ac.cruiseSpeed)}</strong></div>
            <div class="spec-tile"><small>Max Range</small><strong>${escapeHtml(ac.range)}</strong></div>
            <div class="spec-tile"><small>Powerplant</small><strong>${escapeHtml(ac.engines)}</strong></div>
            <div class="spec-tile"><small>In-Flight Wi-Fi</small><strong>${escapeHtml(ac.wifi)}</strong></div>
        </div>
    `;

    container.querySelectorAll('[data-select-flight]').forEach(btn => {
        btn.addEventListener('click', () => {
            state.activeFlightCode = btn.dataset.selectFlight;
            renderFlightRibbon();
            renderFlightsTab();
            onFlightChange();
            switchTab('book-tab');
            showToast(`Ready to book on <strong>${btn.dataset.selectFlight}</strong>.`, 'success', 2200);
        });
    });
}
