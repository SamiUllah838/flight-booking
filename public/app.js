import { state } from './js/state.js';
import { formatPKR, escapeHtml } from './js/config.js';
import { initSeatMap, renderCabin } from './js/seatMap.js';
import { initBookingSearch, openCancelModal, renderBookingForm } from './js/modules/bookingSearch.js';
import { switchTab } from './js/ui.js';

async function fetchStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        if (!res.ok) {
            alert('Supabase Error: ' + (data.error || 'Check your .env keys'));
            return;
        }

        state.seatMatrix = data.seats;
        document.getElementById('stat-total').textContent = data.summary.total;
        document.getElementById('stat-booked').textContent = data.summary.booked;
        document.getElementById('stat-available').textContent = data.summary.available;
        renderCabin();
    } catch (error) {
        alert('Server error: Make sure npm start is running.');
    }
}

async function loadAdminManifest() {
    try {
        const res = await fetch('/api/admin/manifest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: state.savedAdminPassword })
        });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'Could not load the passenger manifest.');
            return;
        }

        document.getElementById('admin-login-box').style.display = 'none';
        document.getElementById('admin-dashboard').style.display = 'block';
        document.getElementById('admin-revenue').textContent = formatPKR(data.totalRevenue, 2);

        const body = document.getElementById('admin-manifest-body');
        body.innerHTML = data.manifest.map((ticket, index) => `
            <tr>
                <td><strong>${escapeHtml(ticket.seat)}</strong></td>
                <td>${escapeHtml(ticket.name)}</td>
                <td>${escapeHtml(ticket.booking_id)}</td>
                <td>${escapeHtml(ticket.seatClass)}</td>
                <td>${formatPKR(ticket.fare)}</td>
                <td><button type="button" class="danger-btn" data-admin-cancel="${index}">Cancel</button></td>
            </tr>
        `).join('');

        body.querySelectorAll('[data-admin-cancel]').forEach(button => {
            button.addEventListener('click', () => {
                const ticket = data.manifest[Number(button.dataset.adminCancel)];
                openCancelModal({
                    ...ticket,
                    fee: Number(ticket.fare) * 0.2,
                    refund: Number(ticket.fare) * 0.8
                });
            });
        });
    } catch (error) {
        alert('Could not reach the admin endpoint.');
    }
}

document.getElementById('admin-login-btn').addEventListener('click', () => {
    state.savedAdminPassword = document.getElementById('admin-password-input').value;
    loadAdminManifest();
});
document.getElementById('admin-refresh-btn').addEventListener('click', loadAdminManifest);

document.querySelectorAll('.tab-btn').forEach(button => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
});

initSeatMap({
    onSelectionChange: renderBookingForm
});
initBookingSearch({
    onDataChange: fetchStatus,
    onAdminRefresh: () => state.savedAdminPassword && loadAdminManifest()
});

renderCabin();
renderBookingForm();
fetchStatus();
