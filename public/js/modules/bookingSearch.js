import { escapeHtml, formatPKR } from '../config.js';
import { state } from '../state.js';
import { calculateBookingTotal } from './fareCalculator.js';
import { buildBoardingPassesHtml, buildInvoiceHtml } from '../receipt.js';

let callbacks = {
    onDataChange: () => {},
    onAdminRefresh: () => {}
};
let pendingCancelTicket = null;

export function initBookingSearch(cbs = {}) {
    callbacks = { ...callbacks, ...cbs };

    document.getElementById('confirm-booking-btn').addEventListener('click', submitBooking);
    document.getElementById('search-btn').addEventListener('click', performSearch);
    document.getElementById('search-query').addEventListener('keydown', event => {
        if (event.key === 'Enter') performSearch();
    });
    document.getElementById('abort-cancel-btn').addEventListener('click', closeCancelModal);
    document.getElementById('confirm-cancel-btn').addEventListener('click', confirmCancellation);
}

export function renderBookingForm() {
    const form = document.getElementById('selected-seats-form');
    const totalBox = document.getElementById('booking-total-box');
    const totalAmount = document.getElementById('booking-total-amount');
    const confirmButton = document.getElementById('confirm-booking-btn');

    form.replaceChildren();
    if (!state.selectedSeats.length) {
        totalBox.style.display = 'none';
        confirmButton.disabled = true;
        return;
    }

    state.selectedSeats.forEach((seat, index) => {
        const row = document.createElement('label');
        row.className = 'passenger-row';

        const seatName = document.createElement('span');
        seatName.textContent = `Seat ${seat.label} • ${formatPKR(seat.fare)}`;

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'passenger-name';
        input.placeholder = `Passenger ${index + 1} full name`;
        input.autocomplete = 'name';
        input.maxLength = 80;
        input.value = seat.name || '';
        input.addEventListener('input', () => {
            state.selectedSeats[index].name = input.value;
        });

        row.append(seatName, input);
        form.appendChild(row);
    });

    totalBox.style.display = 'flex';
    totalAmount.textContent = formatPKR(calculateBookingTotal(state.selectedSeats), 2);
    confirmButton.disabled = false;
}

async function submitBooking() {
    const passengers = state.selectedSeats.map(seat => ({
        name: (seat.name || '').trim(),
        row: seat.row,
        col: seat.col
    }));

    const missingPassenger = passengers.findIndex(passenger => !passenger.name);
    if (missingPassenger !== -1) {
        alert(`Enter passenger name for Seat ${state.selectedSeats[missingPassenger].label}.`);
        document.querySelectorAll('#selected-seats-form input')[missingPassenger]?.focus();
        return;
    }

    const button = document.getElementById('confirm-booking-btn');
    button.disabled = true;
    try {
        const res = await fetch('/api/book', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passengers })
        });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'Booking could not be completed.');
            return;
        }
        if (!data.receipt) {
            alert('The booking was saved, but the receipt could not be generated.');
            return;
        }

        renderReceipt(data.receipt);
        state.selectedSeats = [];
        renderBookingForm();
        await callbacks.onDataChange();
    } catch (error) {
        alert('Network error: the booking could not be completed.');
    } finally {
        button.disabled = state.selectedSeats.length === 0;
    }
}

function renderReceipt(receipt) {
    const container = document.getElementById('boarding-passes-container');
    container.innerHTML = `
        <div class="receipt-actions no-print">
            <button type="button" id="print-booking-receipt" class="btn secondary-btn">Print receipt & boarding pass</button>
        </div>
        <div class="receipt-generated">
            ${buildInvoiceHtml(receipt)}
            ${buildBoardingPassesHtml(receipt)}
        </div>
    `;
    document.getElementById('print-booking-receipt').addEventListener('click', () => window.print());
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function performSearch() {
    const mode = document.getElementById('search-mode').value;
    const query = document.getElementById('search-query').value.trim();
    const box = document.getElementById('search-results');

    if (!query) {
        box.innerHTML = '<p class="subtitle">Enter a Booking ID or Name.</p>';
        return;
    }

    try {
        const res = await fetch(`/api/search?mode=${encodeURIComponent(mode)}&query=${encodeURIComponent(query)}`);
        const tickets = await res.json();
        if (!res.ok) {
            box.innerHTML = '';
            alert(tickets.error || 'Search could not be completed.');
            return;
        }
        if (!tickets.length) {
            box.innerHTML = `<p class="subtitle">No ticket found for "${escapeHtml(query)}".</p>`;
            return;
        }

        box.innerHTML = `
            <table>
                <thead><tr><th>Seat</th><th>Passenger</th><th>ID</th><th>Fare</th><th>Action</th></tr></thead>
                <tbody>${tickets.map((ticket, index) => `
                    <tr>
                        <td>${escapeHtml(ticket.seat)}</td>
                        <td>${escapeHtml(ticket.name)}</td>
                        <td>${escapeHtml(ticket.booking_id)}</td>
                        <td>${formatPKR(ticket.fare)}</td>
                        <td><button type="button" class="danger-btn" data-cancel-ticket="${index}">Cancel</button></td>
                    </tr>
                `).join('')}</tbody>
            </table>
        `;
        box.querySelectorAll('[data-cancel-ticket]').forEach(button => {
            button.addEventListener('click', () => openCancelModal(tickets[Number(button.dataset.cancelTicket)]));
        });
    } catch (error) {
        alert('Network error: ticket search could not be completed.');
    }
}

export function openCancelModal(ticket) {
    pendingCancelTicket = ticket;
    document.getElementById('cancel-details').innerHTML = `
        <p>Seat <strong>${escapeHtml(ticket.seat)}</strong> — ${escapeHtml(ticket.name)} (${escapeHtml(ticket.booking_id)})</p>
        <p>Fare Paid: ${formatPKR(ticket.fare, 2)}</p>
        <p>Cancellation Fee (20%): ${formatPKR(ticket.fee, 2)}</p>
        <p><strong>Refund Amount: ${formatPKR(ticket.refund, 2)}</strong></p>
    `;
    document.getElementById('cancel-modal').classList.remove('hidden');
}

function closeCancelModal() {
    document.getElementById('cancel-modal').classList.add('hidden');
    pendingCancelTicket = null;
}

async function confirmCancellation() {
    if (!pendingCancelTicket) return;

    const button = document.getElementById('confirm-cancel-btn');
    button.disabled = true;
    try {
        const res = await fetch('/api/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: pendingCancelTicket.id })
        });
        const data = await res.json();
        if (!res.ok) {
            alert(data.error || 'Cancellation could not be completed.');
            return;
        }

        closeCancelModal();
        alert(`${data.message}\nRefund: ${formatPKR(data.refund, 2)}`);
        await callbacks.onDataChange();
        await callbacks.onAdminRefresh();
        if (document.getElementById('search-query').value.trim()) await performSearch();
    } catch (error) {
        alert('Network error: cancellation could not be completed.');
    } finally {
        button.disabled = false;
    }
}
