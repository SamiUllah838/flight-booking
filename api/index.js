require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '../public')));

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const PLANE_ROWS = 10;
const PLANE_COLS = 6;
const FIRST_CLASS_ROWS = 2;
const FIRST_CLASS_FARE = 15000.0;
const ECONOMY_FARE = 8000.0;
const EXIT_ROWS = [2]; // 0-indexed => Row 3 (overwing extra legroom)
const TAX_RATE_INCLUDED = 0.12; // 12% airport tax & fuel surcharge itemized inside fare
const CANCELLATION_FEE_RATE = 0.20;

const AIRCRAFT_SPECS = {
    model: 'Airbus A320-214neo',
    registration: 'AP-SLN',
    airline: 'SkyLine Aviation',
    legalName: 'SkyLine Aviation Pvt. Ltd.',
    iataCode: 'SL',
    ntn: 'NTN-7841920-4',
    rows: PLANE_ROWS,
    cols: PLANE_COLS,
    totalSeats: PLANE_ROWS * PLANE_COLS,
    firstClassRows: FIRST_CLASS_ROWS,
    exitRows: EXIT_ROWS,
    cruiseSpeed: '840 km/h',
    range: '6,150 km',
    engines: '2× CFM LEAP-1A',
    wifi: 'High-Speed Ka-Band'
};

const FLIGHT_ROUTES = [
    {
        code: 'SL-402',
        from: 'KHI',
        fromCity: 'Karachi',
        fromAirport: 'Jinnah International (Terminal 1)',
        to: 'DXB',
        toCity: 'Dubai',
        toAirport: 'Dubai International (Terminal 3)',
        departure: '09:30',
        arrival: '11:45',
        boarding: '08:45',
        gate: 'B-14',
        duration: '2h 15m',
        distance: '1,188 km',
        status: 'On Time'
    },
    {
        code: 'SL-718',
        from: 'ISB',
        fromCity: 'Islamabad',
        fromAirport: 'Islamabad International',
        to: 'DXB',
        toCity: 'Dubai',
        toAirport: 'Dubai International (Terminal 3)',
        departure: '14:20',
        arrival: '17:10',
        boarding: '13:35',
        gate: 'A-07',
        duration: '3h 20m',
        distance: '1,934 km',
        status: 'On Time'
    },
    {
        code: 'SL-905',
        from: 'LHE',
        fromCity: 'Lahore',
        fromAirport: 'Allama Iqbal International',
        to: 'DOH',
        toCity: 'Doha',
        toAirport: 'Hamad International',
        departure: '21:15',
        arrival: '23:30',
        boarding: '20:30',
        gate: 'C-04',
        duration: '3h 15m',
        distance: '1,960 km',
        status: 'Scheduled'
    }
];

const ADDONS_CATALOG = [
    { id: 'baggage', name: 'Extra 15 kg Baggage', price: 2200, per: 'passenger', icon: 'luggage', desc: 'Priority tagged checked allowance' },
    { id: 'meal', name: 'Signature Hot Meal', price: 950, per: 'passenger', icon: 'meal', desc: 'Chef-curated onboard dining tray' },
    { id: 'priority', name: 'Priority Boarding', price: 1200, per: 'passenger', icon: 'bolt', desc: 'Fast-track security & Group 1 boarding' },
    { id: 'lounge', name: 'SkyLine Lounge Access', price: 2800, per: 'passenger', icon: 'lounge', desc: 'Executive buffet, Wi-Fi & showers' },
    { id: 'insurance', name: 'Flex Travel Shield', price: 750, per: 'passenger', icon: 'shield', desc: 'Delay & baggage protection up to Rs. 150k' }
];

const PROMO_CODES = {
    SKY10: { type: 'percent', value: 10, label: '10% SkyLine Special' },
    FIRST15: { type: 'percent', value: 15, label: '15% First Class Upgrade', minClass: 'First Class' },
    WELCOME500: { type: 'flat', value: 500, label: 'Rs. 500 Welcome Credit' }
};

const calculateFare = (row) => (row < FIRST_CLASS_ROWS ? FIRST_CLASS_FARE : ECONOMY_FARE);
const seatLabel = (row, col) => `${row + 1}${String.fromCharCode(65 + col)}`;
const seatPosition = (col) => (col === 0 || col === 5 ? 'Window' : col === 2 || col === 3 ? 'Aisle' : 'Middle');
const seatClassName = (row) => (row < FIRST_CLASS_ROWS ? 'First Class' : 'Economy');
const isExitRow = (row) => EXIT_ROWS.includes(row);
const baggageAllowance = (row) => (row < FIRST_CLASS_ROWS ? '40 kg + 10 kg cabin' : '25 kg + 7 kg cabin');

function enrichTicket(t) {
    const fare = Number(t.fare);
    const seatClass = seatClassName(t.row);
    const pos = seatPosition(t.col);
    const baseFare = Math.round(fare * (1 - TAX_RATE_INCLUDED));
    const taxAndFuel = fare - baseFare;
    return {
        ...t,
        fare,
        baseFare,
        taxAndFuel,
        seat: seatLabel(t.row, t.col),
        position: pos,
        seatClass,
        isExitRow: isExitRow(t.row),
        extraLegroom: t.row < FIRST_CLASS_ROWS || isExitRow(t.row),
        baggage: baggageAllowance(t.row),
        boardingGroup: t.row < FIRST_CLASS_ROWS ? 'GROUP 1' : isExitRow(t.row) ? 'GROUP 2' : 'GROUP 3',
        fee: Math.round(fare * CANCELLATION_FEE_RATE),
        refund: Math.round(fare * (1 - CANCELLATION_FEE_RATE))
    };
}

function getFlight(code) {
    return FLIGHT_ROUTES.find(f => f.code === code) || FLIGHT_ROUTES[0];
}

function computePricing(rows, addonIds = [], promoCode = '') {
    const passengerCount = rows.length;
    const seatSubtotal = rows.reduce((sum, r) => sum + calculateFare(r), 0);
    const baseSubtotal = Math.round(seatSubtotal * (1 - TAX_RATE_INCLUDED));
    const taxAndFuelTotal = seatSubtotal - baseSubtotal;

    const cleanAddonIds = Array.isArray(addonIds) ? [...new Set(addonIds)] : [];
    const selectedAddons = ADDONS_CATALOG
        .filter(a => cleanAddonIds.includes(a.id))
        .map(a => ({
            ...a,
            qty: a.per === 'passenger' ? passengerCount : 1,
            lineTotal: a.price * (a.per === 'passenger' ? passengerCount : 1)
        }));
    const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.lineTotal, 0);

    let appliedPromo = null;
    let discount = 0;
    const code = String(promoCode || '').trim().toUpperCase();
    if (code && PROMO_CODES[code] && passengerCount > 0) {
        const promo = PROMO_CODES[code];
        const hasFirst = rows.some(r => r < FIRST_CLASS_ROWS);
        if (!promo.minClass || hasFirst) {
            discount = promo.type === 'percent'
                ? Math.round((seatSubtotal * promo.value) / 100)
                : Math.min(promo.value, seatSubtotal);
            appliedPromo = { code, label: promo.label, amount: discount };
        }
    }

    const grandTotal = Math.max(0, seatSubtotal + addonsTotal - discount);
    return {
        passengerCount,
        seatSubtotal,
        baseSubtotal,
        taxAndFuelTotal,
        taxRatePercent: Math.round(TAX_RATE_INCLUDED * 100),
        selectedAddons,
        addonsTotal,
        appliedPromo,
        discount,
        grandTotal
    };
}

function buildReceiptPayload({ bookingID, tickets, flight, contact, pricing, paymentMethod }) {
    const now = new Date();
    const year = now.getFullYear();
    const hash = crypto
        .createHash('sha256')
        .update(`${bookingID}-${tickets.map(t => t.seat).join(',')}-${flight.code}`)
        .digest('hex')
        .slice(0, 8)
        .toUpperCase();

    return {
        receiptNo: `INV-${year}-${bookingID}-${hash.slice(0, 4)}`,
        paymentRef: `PAY-${hash}`,
        verificationCode: hash,
        bookingID,
        issuedAt: now.toISOString(),
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        paymentMethod: paymentMethod || 'Corporate / Card Checkout',
        aircraft: AIRCRAFT_SPECS,
        flight,
        contact: {
            email: contact?.email ? String(contact.email).trim() : '',
            phone: contact?.phone ? String(contact.phone).trim() : '',
            travelDate: contact?.travelDate || new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
        },
        pricing,
        tickets,
        totalFare: pricing.grandTotal,
        qrPayload: `SKYLINE|${bookingID}|${flight.code}|${flight.from}-${flight.to}|${tickets.map(t => t.seat).join(',')}|${pricing.grandTotal}|${hash}`
    };
}

function ensureDb(res) {
    if (!supabase) {
        res.status(503).json({ error: 'Database credentials missing. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.' });
        return false;
    }
    return true;
}

function checkAdmin(password, res) {
    if (!process.env.ADMIN_PASSWORD) {
        res.status(503).json({ error: 'ADMIN_PASSWORD is not configured on the server.' });
        return false;
    }
    if (!password || password !== process.env.ADMIN_PASSWORD) {
        res.status(401).json({ error: 'Invalid Admin Password.' });
        return false;
    }
    return true;
}

function csvCell(value) {
    let s = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}

// 0. PUBLIC: Aircraft, routes, fares & add-on catalog
app.get('/api/meta', (req, res) => {
    res.json({
        aircraft: AIRCRAFT_SPECS,
        fares: {
            firstClass: FIRST_CLASS_FARE,
            economy: ECONOMY_FARE,
            taxRateIncluded: TAX_RATE_INCLUDED,
            cancellationFeeRate: CANCELLATION_FEE_RATE
        },
        flights: FLIGHT_ROUTES,
        addons: ADDONS_CATALOG,
        promoHints: Object.entries(PROMO_CODES).map(([code, p]) => ({
            code,
            label: p.label,
            minClass: p.minClass || null
        }))
    });
});

// 1. PUBLIC: Get seat occupancy map + class breakdown (hides passenger names)
app.get('/api/status', async (req, res) => {
    if (!ensureDb(res)) return;
    const { data: tickets, error } = await supabase
        .from('tickets')
        .select('row, col');

    if (error) return res.status(500).json({ error: error.message });

    const seats = Array.from({ length: PLANE_ROWS }, () => Array(PLANE_COLS).fill(false));
    let firstBooked = 0;
    let economyBooked = 0;
    let windowBooked = 0;
    let aisleBooked = 0;

    (tickets || []).forEach(t => {
        if (t.row >= 0 && t.row < PLANE_ROWS && t.col >= 0 && t.col < PLANE_COLS) {
            seats[t.row][t.col] = true;
            if (t.row < FIRST_CLASS_ROWS) firstBooked++;
            else economyBooked++;
            const pos = seatPosition(t.col);
            if (pos === 'Window') windowBooked++;
            if (pos === 'Aisle') aisleBooked++;
        }
    });

    const total = PLANE_ROWS * PLANE_COLS;
    const firstTotal = FIRST_CLASS_ROWS * PLANE_COLS;
    const economyTotal = total - firstTotal;
    const booked = firstBooked + economyBooked;

    res.json({
        seats,
        summary: {
            total,
            booked,
            available: total - booked,
            loadFactor: total ? Math.round((booked / total) * 100) : 0,
            first: { total: firstTotal, booked: firstBooked, available: firstTotal - firstBooked },
            economy: { total: economyTotal, booked: economyBooked, available: economyTotal - economyBooked },
            windowAvailable: PLANE_ROWS * 2 - windowBooked,
            aisleAvailable: PLANE_ROWS * 2 - aisleBooked
        }
    });
});

// 2. PUBLIC: Server-side fare quote / promo validation
app.post('/api/quote', (req, res) => {
    const { seats = [], addons = [], promoCode = '' } = req.body || {};
    if (!Array.isArray(seats)) return res.status(400).json({ error: 'Invalid seats list.' });

    const validRows = seats
        .filter(s => Number.isInteger(s.row) && s.row >= 0 && s.row < PLANE_ROWS)
        .map(s => s.row);

    const pricing = computePricing(validRows, addons, promoCode);
    const code = String(promoCode || '').trim().toUpperCase();
    let promoError = null;
    if (code && !pricing.appliedPromo) {
        if (!PROMO_CODES[code]) promoError = `Promo code "${code}" is invalid.`;
        else if (PROMO_CODES[code].minClass) promoError = `${code} requires at least one ${PROMO_CODES[code].minClass} seat.`;
    }

    res.json({ pricing, promoError });
});

// 3. PUBLIC: Book one or multiple seats with conflict checking & executive receipt
app.post('/api/book', async (req, res) => {
    if (!ensureDb(res)) return;
    const { passengers, contact, addons, promoCode, flightCode, paymentMethod } = req.body || {};
    if (!Array.isArray(passengers) || passengers.length === 0) {
        return res.status(400).json({ error: 'No passengers provided.' });
    }
    if (passengers.length > 12) {
        return res.status(400).json({ error: 'Maximum 12 seats allowed per reservation.' });
    }

    const seenSeats = new Set();
    for (const p of passengers) {
        if (!p || !String(p.name || '').trim()) {
            return res.status(400).json({ error: 'Every passenger must have a full name.' });
        }
        if (String(p.name).trim().length < 2) {
            return res.status(400).json({ error: 'Passenger name must be at least 2 characters.' });
        }
        if (!Number.isInteger(p.row) || p.row < 0 || p.row >= PLANE_ROWS || !Number.isInteger(p.col) || p.col < 0 || p.col >= PLANE_COLS) {
            return res.status(400).json({ error: 'Invalid seat coordinates selected.' });
        }
        const key = `${p.row}-${p.col}`;
        if (seenSeats.has(key)) {
            return res.status(400).json({ error: `Duplicate seat ${seatLabel(p.row, p.col)} in request.` });
        }
        seenSeats.add(key);
    }

    // Fetch existing tickets to prevent double-booking and compute next FB1001+ ID
    const { data: existing, error: existingErr } = await supabase
        .from('tickets')
        .select('booking_id, row, col');

    if (existingErr) return res.status(500).json({ error: existingErr.message });

    const occupiedSet = new Set((existing || []).map(t => `${t.row}-${t.col}`));
    const conflict = passengers.find(p => occupiedSet.has(`${p.row}-${p.col}`));
    if (conflict) {
        return res.status(409).json({
            error: `Seat ${seatLabel(conflict.row, conflict.col)} was just booked by another passenger. Please pick a different seat.`
        });
    }

    let maxNum = 1000;
    (existing || []).forEach(t => {
        const num = parseInt(String(t.booking_id || '').replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
    });
    const bookingID = `FB${maxNum + 1}`;

    const rowsToInsert = passengers.map(p => ({
        name: String(p.name).trim().slice(0, 80),
        booking_id: bookingID,
        row: p.row,
        col: p.col,
        fare: calculateFare(p.row)
    }));

    const { data: inserted, error } = await supabase
        .from('tickets')
        .insert(rowsToInsert)
        .select();

    if (error) {
        console.error('Supabase insert error:', error);
        return res.status(400).json({ error: error.message });
    }

    const formatted = inserted.map(enrichTicket);
    const flight = getFlight(flightCode);
    const pricing = computePricing(formatted.map(t => t.row), addons, promoCode);
    const receipt = buildReceiptPayload({
        bookingID,
        tickets: formatted,
        flight,
        contact,
        pricing,
        paymentMethod
    });

    res.json({
        bookingID,
        totalFare: pricing.grandTotal,
        tickets: formatted,
        receipt
    });
});

// 4. PUBLIC: Search specific ticket by Booking ID or Passenger Name
app.get('/api/search', async (req, res) => {
    if (!ensureDb(res)) return;
    const { mode, query } = req.query;
    const q = String(query || '').trim();
    if (!q) return res.json([]);

    let dbQuery = supabase.from('tickets').select('*').order('row', { ascending: true }).order('col', { ascending: true });
    if (mode === 'id') {
        const normalized = /^\d+$/.test(q) ? `FB${q}` : q.toUpperCase();
        dbQuery = dbQuery.ilike('booking_id', normalized);
    } else {
        dbQuery = dbQuery.ilike('name', `%${q}%`);
    }

    const { data, error } = await dbQuery;
    if (error) return res.status(500).json({ error: error.message });

    res.json((data || []).map(enrichTicket));
});

// 5. PUBLIC: Generate official receipt payload for an existing Booking ID
app.post('/api/receipt', async (req, res) => {
    if (!ensureDb(res)) return;
    const { bookingID, flightCode } = req.body || {};
    const q = String(bookingID || '').trim();
    if (!q) return res.status(400).json({ error: 'Booking ID is required.' });

    const normalized = /^\d+$/.test(q) ? `FB${q}` : q.toUpperCase();
    const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .ilike('booking_id', normalized)
        .order('row', { ascending: true })
        .order('col', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    if (!data || !data.length) return res.status(404).json({ error: `No booking found for ${normalized}.` });

    const formatted = data.map(enrichTicket);
    const pricing = computePricing(formatted.map(t => t.row), [], '');
    const receipt = buildReceiptPayload({
        bookingID: data[0].booking_id,
        tickets: formatted,
        flight: getFlight(flightCode),
        contact: {
            email: '',
            phone: '',
            travelDate: data[0].created_at
                ? new Date(data[0].created_at).toISOString().slice(0, 10)
                : new Date().toISOString().slice(0, 10)
        },
        pricing,
        paymentMethod: 'Verified E-Ticket Record'
    });

    res.json({ receipt });
});

// 6. PUBLIC: Move / Upgrade an existing ticket to an available seat
app.post('/api/seat-change', async (req, res) => {
    if (!ensureDb(res)) return;
    const { id, newRow, newCol } = req.body || {};
    if (!id) return res.status(400).json({ error: 'Ticket ID is required.' });
    if (!Number.isInteger(newRow) || newRow < 0 || newRow >= PLANE_ROWS || !Number.isInteger(newCol) || newCol < 0 || newCol >= PLANE_COLS) {
        return res.status(400).json({ error: 'Invalid destination seat.' });
    }

    const { data: ticket, error: findErr } = await supabase
        .from('tickets')
        .select('*')
        .eq('id', id)
        .single();
    if (findErr || !ticket) return res.status(404).json({ error: 'Ticket not found.' });

    const { data: taken } = await supabase
        .from('tickets')
        .select('id')
        .eq('row', newRow)
        .eq('col', newCol);

    if (taken && taken.some(t => t.id !== ticket.id)) {
        return res.status(409).json({ error: `Seat ${seatLabel(newRow, newCol)} is already occupied.` });
    }

    const oldSeat = seatLabel(ticket.row, ticket.col);
    const oldFare = Number(ticket.fare);
    const newFare = calculateFare(newRow);
    const fareDifference = newFare - oldFare;

    const { data: updated, error: updErr } = await supabase
        .from('tickets')
        .update({ row: newRow, col: newCol, fare: newFare })
        .eq('id', id)
        .select()
        .single();

    if (updErr) return res.status(500).json({ error: updErr.message });

    res.json({
        message: `Seat changed from ${oldSeat} to ${seatLabel(newRow, newCol)}.`,
        oldSeat,
        newSeat: seatLabel(newRow, newCol),
        fareDifference,
        ticket: enrichTicket(updated)
    });
});

// 7. PUBLIC / ADMIN: Cancel a ticket and release the seat
app.post('/api/cancel', async (req, res) => {
    if (!ensureDb(res)) return;
    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: 'Ticket ID required.' });

    const { data: ticket, error: findErr } = await supabase
        .from('tickets')
        .select('*')
        .eq('id', id)
        .single();

    if (findErr || !ticket) return res.status(404).json({ error: 'Ticket not found.' });

    const { error: delErr } = await supabase.from('tickets').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    const fare = Number(ticket.fare);
    const fee = Math.round(fare * CANCELLATION_FEE_RATE);
    const refund = fare - fee;

    res.json({
        message: `Ticket cancelled. Seat ${seatLabel(ticket.row, ticket.col)} is now available.`,
        passenger: ticket.name,
        bookingID: ticket.booking_id,
        seat: seatLabel(ticket.row, ticket.col),
        seatClass: seatClassName(ticket.row),
        originalFare: fare,
        cancellationFee: fee,
        refund,
        cancelledAt: new Date().toISOString(),
        refundRef: `RF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    });
});

// 8. ADMIN ONLY: View full passenger manifest + revenue analytics
app.post('/api/admin/manifest', async (req, res) => {
    if (!ensureDb(res)) return;
    const { password } = req.body || {};
    if (!checkAdmin(password, res)) return;

    const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('row', { ascending: true })
        .order('col', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });

    const manifest = (data || []).map(enrichTicket);
    const totalRevenue = manifest.reduce((sum, t) => sum + t.fare, 0);
    const firstTickets = manifest.filter(t => t.row < FIRST_CLASS_ROWS);
    const economyTickets = manifest.filter(t => t.row >= FIRST_CLASS_ROWS);
    const firstRevenue = firstTickets.reduce((sum, t) => sum + t.fare, 0);
    const economyRevenue = economyTickets.reduce((sum, t) => sum + t.fare, 0);
    const uniqueBookings = new Set(manifest.map(t => t.booking_id)).size;

    const maxPossibleRevenue =
        FIRST_CLASS_ROWS * PLANE_COLS * FIRST_CLASS_FARE +
        (PLANE_ROWS - FIRST_CLASS_ROWS) * PLANE_COLS * ECONOMY_FARE;

    const seatTypes = { Window: 0, Middle: 0, Aisle: 0 };
    manifest.forEach(t => { seatTypes[t.position]++; });

    res.json({
        manifest,
        totalRevenue,
        analytics: {
            totalSeats: PLANE_ROWS * PLANE_COLS,
            bookedSeats: manifest.length,
            availableSeats: PLANE_ROWS * PLANE_COLS - manifest.length,
            loadFactor: Math.round((manifest.length / (PLANE_ROWS * PLANE_COLS)) * 100),
            uniqueBookings,
            avgFare: manifest.length ? Math.round(totalRevenue / manifest.length) : 0,
            firstBooked: firstTickets.length,
            firstTotal: FIRST_CLASS_ROWS * PLANE_COLS,
            firstRevenue,
            economyBooked: economyTickets.length,
            economyTotal: (PLANE_ROWS - FIRST_CLASS_ROWS) * PLANE_COLS,
            economyRevenue,
            maxPossibleRevenue,
            remainingPotential: maxPossibleRevenue - totalRevenue,
            seatTypes
        }
    });
});

// 9. ADMIN ONLY: Export passenger manifest CSV
app.post('/api/admin/export-csv', async (req, res) => {
    if (!ensureDb(res)) return;
    const { password } = req.body || {};
    if (!checkAdmin(password, res)) return;

    const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('row', { ascending: true })
        .order('col', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });

    const header = ['Booking ID', 'Passenger Name', 'Seat', 'Position', 'Class', 'Baggage', 'Base Fare (PKR)', 'Tax & Fuel (PKR)', 'Total Fare (PKR)'];
    const lines = [header.map(csvCell).join(',')];

    (data || []).map(enrichTicket).forEach(t => {
        lines.push([
            t.booking_id,
            t.name,
            t.seat,
            t.position,
            t.seatClass,
            t.baggage,
            t.baseFare,
            t.taxAndFuel,
            t.fare
        ].map(csvCell).join(','));
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="skyline-manifest-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\r\n'));
});

// Local development listener (Vercel ignores this and uses module.exports)
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => console.log(`SkyLine Aviation Server running at http://localhost:${PORT}`));
}

const serverless = require('serverless-http');
module.exports = app;
module.exports.handler = serverless(app);
