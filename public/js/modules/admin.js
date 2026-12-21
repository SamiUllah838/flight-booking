import { state } from '../state.js';
import { escapeHtml, formatPKR } from '../config.js';
import { openBookingReceipt, openCancelModal } from './lookup.js';
import { animateNumber, showToast } from '../ui.js';

export function initAdminModule() {
    const loginBtn = document.getElementById('admin-login-btn');
    const passInput = document.getElementById('admin-password-input');
    const refreshBtn = document.getElementById('admin-refresh-btn');
    const exportBtn = document.getElementById('admin-export-btn');
    const logoutBtn = document.getElementById('admin-logout-btn');
    const filterInp = document.getElementById('admin-search-input');
    const classSel = document.getElementById('admin-class-filter');

    if (loginBtn) {
        loginBtn.addEventListener('click', () => {
            state.savedAdminPassword = passInput.value;
            loadAdminManifest();
        });
    }
    if (passInput) {
        passInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                state.savedAdminPassword = passInput.value;
                loadAdminManifest();
            }
        });
    }
    if (refreshBtn) refreshBtn.addEventListener('click', loadAdminManifest);
    if (exportBtn) exportBtn.addEventListener('click', exportCsvManifest);
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            state.savedAdminPassword = '';
            state.adminManifest = [];
            passInput.value = '';
            document.getElementById('admin-dashboard').style.display = 'none';
            document.getElementById('admin-login-box').style.display = 'block';
            showToast('Admin session locked.', 'info', 2000);
        });
    }
    if (filterInp) filterInp.addEventListener('input', renderManifestTable);
    if (classSel) classSel.addEventListener('change', renderManifestTable);
}

export async function loadAdminManifest() {
    if (!state.savedAdminPassword) {
        showToast('Enter the Admin Password first.', 'warn');
        return;
    }

    try {
        const res = await fetch('/api/admin/manifest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: state.savedAdminPassword })
        });
        const data = await res.json();
        if (!res.ok) {
            state.savedAdminPassword = '';
            showToast(data.error || 'Access denied.', 'error');
            return;
        }

        state.adminManifest = data.manifest || [];
        state.adminAnalytics = data.analytics || null;

        document.getElementById('admin-login-box').style.display = 'none';
        document.getElementById('admin-dashboard').style.display = 'block';

        renderAnalytics();
        renderManifestTable();
    } catch {
        showToast('Could not reach admin endpoint.', 'error');
    }
}

function renderAnalytics() {
    const a = state.adminAnalytics;
    if (!a) return;

    animateNumber(document.getElementById('kpi-revenue'), a.firstRevenue + a.economyRevenue, v => formatPKR(Math.round(v)));
    animateNumber(document.getElementById('kpi-load'), a.loadFactor, v => `${Math.round(v)}%`);
    animateNumber(document.getElementById('kpi-bookings'), a.uniqueBookings, v => String(Math.round(v)));
    animateNumber(document.getElementById('kpi-avg'), a.avgFare, v => formatPKR(Math.round(v)));

    document.getElementById('kpi-potential-sub').textContent = `Potential left: ${formatPKR(a.remainingPotential)}`;
    document.getElementById('kpi-seats-sub').textContent = `${a.bookedSeats} / ${a.totalSeats} seats filled`;

    const firstPct = Math.round((a.firstBooked / a.firstTotal) * 100) || 0;
    const econPct = Math.round((a.economyBooked / a.economyTotal) * 100) || 0;
    const totalBooked = Math.max(1, a.bookedSeats);
    const winPct = Math.round((a.seatTypes.Window / totalBooked) * 100);
    const aislePct = Math.round((a.seatTypes.Aisle / totalBooked) * 100);
    const midPct = Math.round((a.seatTypes.Middle / totalBooked) * 100);

    document.getElementById('admin-analytics-body').innerHTML = `
        <div class="analytics-row">
            <div>
                <div class="bar-row">
                    <div class="bar-row-label"><span>First Class (${a.firstBooked}/${a.firstTotal})</span><strong class="mono">${formatPKR(a.firstRevenue)}</strong></div>
                    <div class="progress-track"><div class="progress-fill first" style="width:${firstPct}%"></div></div>
                </div>
                <div class="bar-row">
                    <div class="bar-row-label"><span>Economy (${a.economyBooked}/${a.economyTotal})</span><strong class="mono">${formatPKR(a.economyRevenue)}</strong></div>
                    <div class="progress-track"><div class="progress-fill econ" style="width:${econPct}%"></div></div>
                </div>
            </div>
            <div>
                <div class="bar-row">
                    <div class="bar-row-label"><span>Window Preference</span><strong class="mono">${a.seatTypes.Window} (${winPct}%)</strong></div>
                    <div class="progress-track"><div class="progress-fill total" style="width:${winPct}%"></div></div>
                </div>
                <div class="bar-row">
                    <div class="bar-row-label"><span>Aisle / Middle Split</span><strong class="mono">${a.seatTypes.Aisle} / ${a.seatTypes.Middle}</strong></div>
                    <div class="progress-track"><div class="progress-fill econ" style="width:${aislePct + midPct ? Math.round((aislePct / (aislePct + midPct)) * 100) : 0}%"></div></div>
                </div>
            </div>
        </div>
    `;
}

function renderManifestTable() {
    const q = (document.getElementById('admin-search-input')?.value || '').trim().toLowerCase();
    const cls = document.getElementById('admin-class-filter')?.value || 'all';
    const tbody = document.getElementById('admin-manifest-body');
    if (!tbody) return;

    const filtered = state.adminManifest.filter(t => {
        if (cls !== 'all' && t.seatClass !== cls) return false;
        if (!q) return true;
        return (
            t.name.toLowerCase().includes(q) ||
            t.booking_id.toLowerCase().includes(q) ||
            t.seat.toLowerCase().includes(q)
        );
    });

    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No passengers match the current filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((t, idx) => `
        <tr>
            <td><strong class="mono" style="color:${t.seatClass === 'First Class' ? 'var(--gold)' : 'var(--sky)'};">${escapeHtml(t.seat)}</strong></td>
            <td>${escapeHtml(t.name)}</td>
            <td class="mono">${escapeHtml(t.booking_id)}</td>
            <td>${escapeHtml(t.seatClass === 'First Class' ? 'First' : 'Econ')}</td>
            <td class="mono">${formatPKR(t.fare)}</td>
            <td>
                <div style="display:flex;gap:0.3rem;">
                    <button type="button" class="btn secondary-btn btn-xs" data-adm-receipt="${escapeHtml(t.booking_id)}" title="View Receipt">🧾</button>
                    <button type="button" class="btn danger-btn btn-xs" data-adm-cancel="${idx}" title="Cancel & Release">Release</button>
                </div>
            </td>
        </tr>
    `).join('');

    tbody.querySelectorAll('[data-adm-receipt]').forEach(btn => {
        btn.addEventListener('click', () => openBookingReceipt(btn.dataset.admReceipt));
    });
    tbody.querySelectorAll('[data-adm-cancel]').forEach(btn => {
        btn.addEventListener('click', () => openCancelModal(filtered[Number(btn.dataset.admCancel)]));
    });
}

async function exportCsvManifest() {
    if (!state.savedAdminPassword) return;
    try {
        const res = await fetch('/api/admin/export-csv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: state.savedAdminPassword })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({ error: 'Export failed.' }));
            return showToast(err.error, 'error');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `skyline-manifest-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Passenger manifest exported as CSV.', 'success');
    } catch {
        showToast('Failed to export CSV.', 'error');
    }
}
