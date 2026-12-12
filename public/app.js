let seatMatrix = Array.from({ length: 10 }, () => Array(6).fill(false));
let selectedSeats = [];
let pendingCancelTicket = null;
let savedAdminPassword = '';

const FIRST_CLASS_FARE = 15000;
const ECONOMY_FARE = 8000;

async function fetchStatus() {
    renderCabin();
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        if (!res.ok) {
            alert('Supabase Error: ' + (data.error || 'Check your .env keys'));
            return;
        }
        seatMatrix = data.seats;
        document.getElementById('stat-total').textContent = data.summary.total;
        document.getElementById('stat-booked').textContent = data.summary.booked;
        document.getElementById('stat-available').textContent = data.summary.available;
        renderCabin();
    } catch (err) {
        alert('Server error: Make sure npm start is running.');
    }
}


function renderCabin() {
    const firstGrid = document.getElementById('first-class-grid');
    const econGrid = document.getElementById('economy-class-grid');
    firstGrid.innerHTML = '';
    econGrid.innerHTML = '';

    for (let r = 0; r < 10; r++) {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'seat-row';

        const rowNum = document.createElement('span');
        rowNum.textContent = r + 1;
        rowDiv.appendChild(rowNum);

        for (let c = 0; c < 6; c++) {
            if (c === 3) rowDiv.appendChild(document.createElement('span'));

            const btn = document.createElement('button');
            const label = `${r + 1}${String.fromCharCode(65 + c)}`;
            const isBooked = seatMatrix[r]?.[c];
            const isSelected = selectedSeats.some(s => s.row === r && s.col === c);

            btn.className = 'seat' + (isBooked ? ' booked' : isSelected ? ' selected' : '');
            btn.textContent = isBooked ? '✕' : label;
            btn.disabled = isBooked;
            btn.onclick = () => toggleSeat(r, c, label);
            rowDiv.appendChild(btn);
        }

        (r < 2 ? firstGrid : econGrid).appendChild(rowDiv);
    }
}

function toggleSeat(row, col, label) {
    const idx = selectedSeats.findIndex(s => s.row === row && s.col === col);
    if (idx > -1) selectedSeats.splice(idx, 1);
    else selectedSeats.push({ row, col, label, fare: row < 2 ? FIRST_CLASS_FARE : ECONOMY_FARE });

    renderCabin();
    renderBookingForm();
}

function renderBookingForm() {
    const form = document.getElementById('selected-seats-form');
    const totalBox = document.getElementById('booking-total-box');
    const totalAmt = document.getElementById('booking-total-amount');
    const btn = document.getElementById('confirm-booking-btn');

    form.innerHTML = '';
    if (selectedSeats.length === 0) {
        totalBox.style.display = 'none';
        btn.disabled = true;
        return;
    }

    let sum = 0;
    selectedSeats.forEach((s, i) => {
        sum += s.fare;
        const div = document.createElement('div');
        div.className = 'passenger-row';
        div.innerHTML = `<span>Seat ${s.label}</span><input type="text" placeholder="Passenger ${i + 1} full name">`;
        form.appendChild(div);
    });

    totalBox.style.display = 'flex';
    totalAmt.textContent = `Rs. ${sum.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`;
    btn.disabled = false;
}

document.getElementById('confirm-booking-btn').onclick = async () => {
    const inputs = document.querySelectorAll('#selected-seats-form input');
    const passengers = [];

    for (let i = 0; i < selectedSeats.length; i++) {
        const name = inputs[i].value.trim();
        if (!name) return alert(`Enter passenger name for Seat ${selectedSeats[i].label}.`);
        passengers.push({ name, row: selectedSeats[i].row, col: selectedSeats[i].col });
    }

    const res = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passengers })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);

    document.getElementById('boarding-passes-container').innerHTML = data.tickets.map(t => `
        <div class="boarding-pass">
            <h4>✈ AIRBUS A320 BOARDING PASS</h4>
            <div>Passenger : ${t.name}</div>
            <div>Booking ID: ${t.booking_id}</div>
            <div>Seat/Class: ${t.seat} (${t.seatClass})</div>
            <div>Fare Paid : Rs. ${Number(t.fare).toFixed(2)}</div>
        </div>
    `).join('');

    selectedSeats = [];
    renderBookingForm();
    fetchStatus();
};
// PUBLIC SEARCH
document.getElementById('search-btn').onclick = async () => {
    const mode = document.getElementById('search-mode').value;
    const query = document.getElementById('search-query').value.trim();
    const box = document.getElementById('search-results');
    if (!query) return (box.innerHTML = '<p class="subtitle">Enter a Booking ID or Name.</p>');

    const res = await fetch(`/api/search?mode=${mode}&query=${encodeURIComponent(query)}`);
    const tickets = await res.json();
    if (!tickets.length) return (box.innerHTML = `<p class="subtitle">No ticket found for "${query}".</p>`);

    box.innerHTML = `<table>
        <thead><tr><th>Seat</th><th>Passenger</th><th>ID</th><th>Fare</th><th>Action</th></tr></thead>
        <tbody>${tickets.map(t => `<tr>
            <td>${t.seat}</td><td>${t.name}</td><td>${t.booking_id}</td><td>Rs. ${Number(t.fare).toFixed(0)}</td>
            <td><button class="danger-btn" onclick='openCancelModal(${JSON.stringify(t)})'>Cancel</button></td>
        </tr>`).join('')}</tbody>
    </table>`;
};

// ADMIN LOGIN & MANIFEST
async function loadAdminManifest() {
    const res = await fetch('/api/admin/manifest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: savedAdminPassword })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error);

    document.getElementById('admin-login-box').style.display = 'none';
    document.getElementById('admin-dashboard').style.display = 'block';
    document.getElementById('admin-revenue').textContent = `Rs. ${data.totalRevenue.toLocaleString('en-PK', { minimumFractionDigits: 2 })}`;

    document.getElementById('admin-manifest-body').innerHTML = data.manifest.map(t => {
        const cancelObj = { ...t, fee: Number(t.fare) * 0.2, refund: Number(t.fare) * 0.8 };
        return `<tr>
            <td><strong>${t.seat}</strong></td>
            <td>${t.name}</td>
            <td>${t.booking_id}</td>
            <td>${t.seatClass}</td>
            <td>Rs. ${Number(t.fare).toFixed(0)}</td>
            <td><button class="danger-btn" onclick='openCancelModal(${JSON.stringify(cancelObj)})'>Cancel</button></td>
        </tr>`;
    }).join('');
}

document.getElementById('admin-login-btn').onclick = () => {
    savedAdminPassword = document.getElementById('admin-password-input').value;
    loadAdminManifest();
};
document.getElementById('admin-refresh-btn').onclick = loadAdminManifest;

// CANCELLATION MODAL
function openCancelModal(ticket) {
    pendingCancelTicket = ticket;
    document.getElementById('cancel-details').innerHTML = `
        <p>Seat <strong>${ticket.seat}</strong> — ${ticket.name} (${ticket.booking_id})</p>
        <p>Fare Paid: Rs. ${Number(ticket.fare).toFixed(2)}</p>
        <p>Cancellation Fee (20%): Rs. ${Number(ticket.fee).toFixed(2)}</p>
        <p><strong>Refund Amount: Rs. ${Number(ticket.refund).toFixed(2)}</strong></p>
    `;
    document.getElementById('cancel-modal').classList.remove('hidden');
}

document.getElementById('abort-cancel-btn').onclick = () => {
    document.getElementById('cancel-modal').classList.add('hidden');
};

document.getElementById('confirm-cancel-btn').onclick = async () => {
    if (!pendingCancelTicket) return;
    const res = await fetch('/api/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pendingCancelTicket.id })
    });
    const data = await res.json();
    document.getElementById('cancel-modal').classList.add('hidden');
    if (!res.ok) return alert(data.error);

    alert(`${data.message}\nRefund: Rs. ${Number(data.refund).toFixed(2)}`);
    fetchStatus();
    if (savedAdminPassword) loadAdminManifest();
    if (document.getElementById('search-query').value.trim()) document.getElementById('search-btn').click();
};

// TAB SWITCHING
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.add('active');
    };
});

fetchStatus();
