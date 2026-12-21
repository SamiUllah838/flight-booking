import { state } from './state.js';
import { formatPKR, seatLabel, seatPosition, seatClassName, isExitRow } from './config.js';
import { calculateSeatFare } from './modules/fareCalculator.js';
import { showToast } from './ui.js';

let tooltipEl = null;
let callbacks = {
    onSelectionChange: () => {},
    onSeatChangePick: () => {}
};

export function initSeatMap(cbs = {}) {
    callbacks = { ...callbacks, ...cbs };
    tooltipEl = document.getElementById('seat-tooltip');

    document.querySelectorAll('.filter-chips .chip').forEach(chip => {
        chip.addEventListener('click', () => {
            document.querySelectorAll('.filter-chips .chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            state.seatFilter = chip.dataset.filter;
            renderCabin();
        });
    });

    const autoBtn = document.getElementById('autopick-seat-btn');
    if (autoBtn) autoBtn.addEventListener('click', autoPickBestSeat);

    const clearBtn = document.getElementById('clear-seats-btn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (!state.selectedSeats.length) return;
            state.selectedSeats = [];
            renderCabin();
            callbacks.onSelectionChange();
            showToast('Cleared all selected seats.', 'info', 2000);
        });
    }

    const cancelMoveBtn = document.getElementById('cancel-seat-change-btn');
    if (cancelMoveBtn) {
        cancelMoveBtn.addEventListener('click', () => {
            state.seatChangeTicket = null;
            updateSeatChangeBanner();
            renderCabin();
        });
    }

    // Hide tooltip on scroll
    window.addEventListener('scroll', hideTooltip, { passive: true });
}

export function updateSeatChangeBanner() {
    const banner = document.getElementById('seat-mode-banner');
    const text = document.getElementById('seat-mode-text');
    if (!banner || !text) return;

    if (state.seatChangeTicket) {
        banner.classList.add('active');
        text.textContent = `Moving ${state.seatChangeTicket.name} (from ${state.seatChangeTicket.seat}) — click any available seat.`;
    } else {
        banner.classList.remove('active');
    }
}

function matchesFilter(row, col) {
    const f = state.seatFilter;
    if (f === 'all') return true;
    const pos = seatPosition(col);
    const isFirst = row < state.meta.aircraft.firstClassRows;
    const isExit = isExitRow(row, state.meta.aircraft.exitRows);
    if (f === 'window') return pos === 'Window';
    if (f === 'aisle') return pos === 'Aisle';
    if (f === 'first') return isFirst;
    if (f === 'economy') return !isFirst;
    if (f === 'exit') return isExit;
    return true;
}

function showTooltip(e, row, col, isBooked, isSelected) {
    if (!tooltipEl) return;
    const label = seatLabel(row, col);
    const pos = seatPosition(col);
    const firstRows = state.meta.aircraft.firstClassRows;
    const cls = seatClassName(row, firstRows);
    const exit = isExitRow(row, state.meta.aircraft.exitRows);
    const fare = calculateSeatFare(row);

    const statusText = isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available';
    const statusCls = isBooked ? 'bkd' : isSelected ? 'sel' : 'avail';
    const perk = row < firstRows
        ? 'Executive Suite • 40 kg baggage'
        : exit
            ? 'Extra Legroom • Overwing Exit'
            : 'Standard Recline • 25 kg baggage';

    tooltipEl.innerHTML = `
        <div class="tt-head">
            <span class="tt-seat">Seat ${label}</span>
            <span class="tt-badge ${statusCls}">${statusText}</span>
        </div>
        <div class="tt-meta">
            ${cls} • ${pos}<br>
            ${perk}
        </div>
        <div class="tt-price">
            <span>Fare (incl. tax)</span>
            <span>${formatPKR(fare)}</span>
        </div>
    `;
    tooltipEl.classList.add('visible');
    positionTooltip(e);
}

function positionTooltip(e) {
    if (!tooltipEl) return;
    const pad = 16;
    const rect = tooltipEl.getBoundingClientRect();
    let x = e.clientX + pad;
    let y = e.clientY - rect.height / 2;
    if (x + rect.width > window.innerWidth - 10) x = e.clientX - rect.width - pad;
    if (y < 10) y = 10;
    if (y + rect.height > window.innerHeight - 10) y = window.innerHeight - rect.height - 10;
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
}

function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove('visible');
}

export function renderCabin() {
    const firstGrid = document.getElementById('first-class-grid');
    const econGrid = document.getElementById('economy-class-grid');
    if (!firstGrid || !econGrid) return;

    firstGrid.innerHTML = '';
    econGrid.innerHTML = '';

    const rows = state.meta.aircraft.rows;
    const cols = state.meta.aircraft.cols;
    const firstRows = state.meta.aircraft.firstClassRows;
    const exitRows = state.meta.aircraft.exitRows;

    for (let r = 0; r < rows; r++) {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'seat-row';
        rowDiv.style.animationDelay = `${r * 28}ms`;

        const rowNum = document.createElement('span');
        rowNum.className = 'row-num';
        rowNum.textContent = r + 1;
        rowDiv.appendChild(rowNum);

        for (let c = 0; c < cols; c++) {
            if (c === 3) {
                const aisle = document.createElement('span');
                aisle.className = 'aisle-marker';
                aisle.textContent = '│';
                rowDiv.appendChild(aisle);
            }

            const btn = document.createElement('button');
            const label = seatLabel(r, c);
            const isBooked = Boolean(state.seatMatrix[r]?.[c]);
            const isSelected = state.selectedSeats.some(s => s.row === r && s.col === c);
            const isFirst = r < firstRows;
            const isExit = isExitRow(r, exitRows);
            const filterMatch = matchesFilter(r, c);

            btn.type = 'button';
            btn.className = [
                'seat',
                isFirst ? 'first-class' : '',
                isExit ? 'exit-legroom' : '',
                isBooked ? 'booked' : '',
                isSelected ? 'selected' : '',
                state.seatChangeTicket && !isBooked ? 'seat-change-target' : '',
                state.seatFilter !== 'all' && !isBooked && !isSelected && !filterMatch ? 'dimmed' : '',
                state.seatFilter !== 'all' && !isBooked && filterMatch ? 'highlight-pulse' : ''
            ].filter(Boolean).join(' ');

            btn.textContent = isBooked ? '×' : label;
            btn.disabled = isBooked;
            btn.setAttribute('aria-label', `Seat ${label}, ${isFirst ? 'First Class' : 'Economy'}, ${seatPosition(c)}, ${isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available'}`);

            btn.addEventListener('click', () => handleSeatClick(r, c, label));
            btn.addEventListener('mouseenter', (e) => showTooltip(e, r, c, isBooked, isSelected));
            btn.addEventListener('mousemove', positionTooltip);
            btn.addEventListener('mouseleave', hideTooltip);

            rowDiv.appendChild(btn);
        }

        (r < firstRows ? firstGrid : econGrid).appendChild(rowDiv);
    }

    updateSeatChangeBanner();
}

function handleSeatClick(row, col, label) {
    hideTooltip();

    // If user is in Seat Change mode from Manage Booking
    if (state.seatChangeTicket) {
        callbacks.onSeatChangePick(row, col, label);
        return;
    }

    const idx = state.selectedSeats.findIndex(s => s.row === row && s.col === col);
    if (idx > -1) {
        state.selectedSeats.splice(idx, 1);
    } else {
        if (state.selectedSeats.length >= 12) {
            showToast('Maximum 12 seats allowed per reservation.', 'warn');
            return;
        }
        const fare = calculateSeatFare(row);
        state.selectedSeats.push({ row, col, label, fare, name: '' });
        state.selectedSeats.sort((a, b) => a.row - b.row || a.col - b.col);
    }

    if (state.bookingStep === 3) state.bookingStep = 1;
    renderCabin();
    callbacks.onSelectionChange();
}

export function autoPickBestSeat() {
    if (state.seatChangeTicket) {
        showToast('Finish or cancel your seat move first.', 'warn');
        return;
    }
    const rows = state.meta.aircraft.rows;
    const cols = state.meta.aircraft.cols;
    // Prefer window seats in Economy exit row, then window in First, then any window, then aisle, then any
    const candidates = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const occupied = state.seatMatrix[r]?.[c];
            const picked = state.selectedSeats.some(s => s.row === r && s.col === c);
            if (!occupied && !picked && matchesFilter(r, c)) {
                let score = 0;
                const pos = seatPosition(c);
                if (isExitRow(r, state.meta.aircraft.exitRows)) score += 30;
                if (pos === 'Window') score += 20;
                if (pos === 'Aisle') score += 10;
                if (r < state.meta.aircraft.firstClassRows) score += 5;
                candidates.push({ row: r, col: c, score });
            }
        }
    }

    if (!candidates.length) {
        showToast('No matching available seats left to auto-pick.', 'warn');
        return;
    }

    candidates.sort((a, b) => b.score - a.score || a.row - b.row);
    const best = candidates[0];
    const label = seatLabel(best.row, best.col);
    handleSeatClick(best.row, best.col, label);
    showToast(`Auto-picked best seat: <strong>${label}</strong> (${seatPosition(best.col)})`, 'success', 2400);
}
