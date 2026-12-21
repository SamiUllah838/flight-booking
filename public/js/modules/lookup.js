import { state } from '../state.js';
import { escapeHtml, formatPKR } from '../config.js';
import { showReceiptModal } from '../receipt.js';
import { renderCabin } from '../seatMap.js';
import { openModal, closeModal, showToast } from '../ui.js';

let onDataChange = () => {};

export function initLookupModule(cb) {
    onDataChange = cb || (() => {});

    const searchBtn = document.getElementById('search-btn');
    const queryInp = document.getElementById('search-query');

    if (searchBtn) searchBtn.addEventListener('click', performSearch);
    if (queryInp) {
        queryInp.addEventListener('keydown', e => {
            if (e.key === 'Enter') performSearch();
        });
    }

    const abortBtn = document.getElementById('abort-cancel-btn');
    if (abortBtn) abortBtn.addEventListener('click', () => closeModal('cancel-modal'));

    const confirmBtn = document.getElementById('confirm-cancel-btn');
    if (confirmBtn) confirmBtn.addEventListener('click', executeCancel);
}

export async function performSearch() {
    const mode = document.getElementById('search-mode').value;
    const query = document.getElementById('search-query').value.trim();
    const box = document.getElementById('search-results');

    if (!query) {
        box.innerHTML = '<div class="empty-state"><div class="empty-icon">🔎</div><h4>Find your booking</h4><p>Enter a Booking PNR (e.g. FB1001 or 1001) or Passenger Name to view receipts, move seats, or cancel.</p></div>';
        return;
    }

    box.innerHTML = '<div class="skeleton" style="height:68px;margin-bottom:8px;"></div><div class="skeleton" style="height:68px;"></div>';

    try {
        const res = await fetch(`/api/search?mode=${encodeURIComponent(mode)}&query=${encodeURIComponent(query)}`);
        const tickets = await res.json();
        if (!res.ok) {
            showToast(tickets.error || 'Search failed.', 'error');
            box.innerHTML = '';
            return;
        }

        if (!tickets.length) {
            box.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><h4>No matching tickets</h4><p>Nothing found for "${escapeHtml(query)}". Check your Booking ID or spelling.</p></div>`;
            return;
        }

        box.innerHTML = tickets.map((t, idx) => `
            <div class="ticket-result-card">
                <div class="ticket-info">
                    <strong>${escapeHtml(t.name)}</strong>
                    <div class="ticket-meta">
                        <span>PNR: ${escapeHtml(t.booking_id)}</span>
                        <span>• Seat ${escapeHtml(t.seat)} (${escapeHtml(t.position)})</span>
                        <span>• ${escapeHtml(t.seatClass)}</span>
                        <span>• ${formatPKR(t.fare)}</span>
                    </div>
                </div>
                <div class="ticket-actions">
                    <button type="button" class="btn secondary-btn btn-xs" data-receipt="${escapeHtml(t.booking_id)}">🧾 Receipt</button>
                    <button type="button" class="btn success-btn btn-xs" data-move-idx="${idx}">⇄ Move Seat</button>
                    <button type="button" class="btn danger-btn btn-xs" data-cancel-idx="${idx}">Cancel</button>
                </div>
            </div>
        `).join('');

        box.querySelectorAll('[data-receipt]').forEach(btn => {
            btn.addEventListener('click', () => openBookingReceipt(btn.dataset.receipt));
        });
        box.querySelectorAll('[data-move-idx]').forEach(btn => {
            btn.addEventListener('click', () => startSeatMove(tickets[Number(btn.dataset.moveIdx)]));
        });
        box.querySelectorAll('[data-cancel-idx]').forEach(btn => {
            btn.addEventListener('click', () => openCancelModal(tickets[Number(btn.dataset.cancelIdx)]));
        });
    } catch {
        showToast('Network error during search.', 'error');
    }
}

export async function openBookingReceipt(bookingID) {
    try {
        const res = await fetch('/api/receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookingID, flightCode: state.activeFlightCode })
        });
        const data = await res.json();
        if (!res.ok) return showToast(data.error || 'Could not load receipt.', 'error');
        showReceiptModal(data.receipt, 'invoice');
    } catch {
        showToast('Network error loading receipt.', 'error');
    }
}

function startSeatMove(ticket) {
    state.seatChangeTicket = ticket;
    renderCabin();
    showToast(`Click any green available seat on the A320 map to move <strong>${escapeHtml(ticket.name)}</strong>.`, 'info', 4200);
}

export async function completeSeatMove(newRow, newCol, newLabel) {
    const ticket = state.seatChangeTicket;
    if (!ticket) return;

    try {
        const res = await fetch('/api/seat-change', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: ticket.id, newRow, newCol })
        });
        const data = await res.json();
        if (!res.ok) {
            showToast(data.error || 'Seat move failed.', 'error');
            return;
        }

        const diffText = data.fareDifference === 0
            ? 'No fare difference.'
            : data.fareDifference > 0
                ? `Upgrade diff: +${formatPKR(data.fareDifference)}.`
                : `Downgrade diff: ${formatPKR(data.fareDifference)}.`;

        state.seatChangeTicket = null;
        showToast(`Moved <strong>${escapeHtml(ticket.name)}</strong> from ${data.oldSeat} → <strong>${newLabel}</strong>. ${diffText}`, 'success', 4500);
        await onDataChange();
        if (document.getElementById('search-query').value.trim()) performSearch();
    } catch {
        showToast('Network error while moving seat.', 'error');
    }
}

export function openCancelModal(ticket) {
    state.pendingCancelTicket = ticket;
    const details = document.getElementById('cancel-details');
    details.innerHTML = `
        <div class="summary-box" style="margin:0.5rem 0 0;">
            <div class="summary-line"><span>Passenger</span><strong>${escapeHtml(ticket.name)}</strong></div>
            <div class="summary-line"><span>Booking PNR</span><strong>${escapeHtml(ticket.booking_id)}</strong></div>
            <div class="summary-line"><span>Seat & Class</span><strong>${escapeHtml(ticket.seat)} (${escapeHtml(ticket.seatClass)})</strong></div>
            <div class="summary-line"><span>Original Fare Paid</span><strong>${formatPKR(ticket.fare, 2)}</strong></div>
            <div class="summary-line" style="color:var(--rose);"><span>Cancellation Fee (20%)</span><strong style="color:var(--rose);">− ${formatPKR(ticket.fee, 2)}</strong></div>
            <div class="summary-total"><span>Refund Amount</span><strong style="color:var(--emerald);">${formatPKR(ticket.refund, 2)}</strong></div>
        </div>
    `;
    openModal('cancel-modal');
}

async function executeCancel() {
    const ticket = state.pendingCancelTicket;
    if (!ticket) return;

    const btn = document.getElementById('confirm-cancel-btn');
    if (btn) btn.disabled = true;

    try {
        const res = await fetch('/api/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: ticket.id })
        });
        const data = await res.json();
        closeModal('cancel-modal');
        if (!res.ok) return showToast(data.error || 'Cancellation failed.', 'error');

        showToast(
            `Cancelled Seat <strong>${data.seat}</strong> (${data.refundRef}). Refund: <strong>${formatPKR(data.refund, 2)}</strong>.`,
            'success',
            5000
        );
        state.pendingCancelTicket = null;
        await onDataChange();
        if (document.getElementById('search-query').value.trim()) performSearch();
    } catch {
        showToast('Network error during cancellation.', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}
