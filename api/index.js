require('dotenv').config();
const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const PLANE_ROWS = 10;
const PLANE_COLS = 6;
const FIRST_CLASS_ROWS = 2;
const FIRST_CLASS_FARE = 15000.0;
const ECONOMY_FARE = 8000.0;
const CANCELLATION_FEE_RATE = 0.20;

const calculateFare = (row) => (row < FIRST_CLASS_ROWS ? FIRST_CLASS_FARE : ECONOMY_FARE);
const seatLabel = (row, col) => `${row + 1}${String.fromCharCode(65 + col)}`;

// 1. PUBLIC: Get seat occupancy map only (hides passenger names)
app.get('/api/status', async (req, res) => {
    const { data: tickets, error } = await supabase
        .from('tickets')
        .select('row, col');

    if (error) return res.status(500).json({ error: error.message });

    const seats = Array.from({ length: PLANE_ROWS }, () => Array(PLANE_COLS).fill(false));
    tickets.forEach(t => { seats[t.row][t.col] = true; });

    const total = PLANE_ROWS * PLANE_COLS;
    res.json({
        seats,
        summary: { total, booked: tickets.length, available: total - tickets.length }
    });
});

// 2. PUBLIC: Book one or multiple seats
app.post('/api/book', async (req, res) => {
    const { passengers } = req.body;
    if (!Array.isArray(passengers) || passengers.length === 0) {
        return res.status(400).json({ error: 'No passengers provided.' });
    }

    // Generate next FB1001+ Booking ID
    const { data: existing } = await supabase.from('tickets').select('booking_id');
    let maxNum = 1000;
    (existing || []).forEach(t => {
        const num = parseInt(t.booking_id.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
    });
    const bookingID = `FB${maxNum + 1}`;

    const rowsToInsert = passengers.map(p => ({
        name: p.name.trim(),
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


    const formatted = inserted.map(t => ({
        ...t,
        seat: seatLabel(t.row, t.col),
        seatClass: t.row < FIRST_CLASS_ROWS ? 'First Class' : 'Economy'
    }));

    const totalFare = formatted.reduce((sum, t) => sum + Number(t.fare), 0);
    res.json({ bookingID, totalFare, tickets: formatted });
});
// 3. PUBLIC: Search specific ticket by Booking ID or Passenger Name
app.get('/api/search', async (req, res) => {
    const { mode, query } = req.query;
    const q = (query || '').trim();
    if (!q) return res.json([]);

    let dbQuery = supabase.from('tickets').select('*');
    if (mode === 'id') {
        const normalized = /^\d+$/.test(q) ? `FB${q}` : q.toUpperCase();
        dbQuery = dbQuery.ilike('booking_id', normalized);
    } else {
        dbQuery = dbQuery.ilike('name', `%${q}%`);
    }

    const { data, error } = await dbQuery;
    if (error) return res.status(500).json({ error: error.message });

    res.json((data || []).map(t => ({
        ...t,
        seat: seatLabel(t.row, t.col),
        seatClass: t.row < FIRST_CLASS_ROWS ? 'First' : 'Economy',
        fee: Number(t.fare) * CANCELLATION_FEE_RATE,
        refund: Number(t.fare) * (1 - CANCELLATION_FEE_RATE)
    })));
});

// 4. PUBLIC / ADMIN: Cancel a ticket and release the seat
app.post('/api/cancel', async (req, res) => {
    const { id } = req.body;
    const { data: ticket, error: findErr } = await supabase
        .from('tickets')
        .select('*')
        .eq('id', id)
        .single();

    if (findErr || !ticket) return res.status(404).json({ error: 'Ticket not found.' });

    const { error: delErr } = await supabase.from('tickets').delete().eq('id', id);
    if (delErr) return res.status(500).json({ error: delErr.message });

    const fee = Number(ticket.fare) * CANCELLATION_FEE_RATE;
    const refund = Number(ticket.fare) - fee;

    res.json({
        message: `Ticket cancelled. Seat ${seatLabel(ticket.row, ticket.col)} is now available.`,
        passenger: ticket.name,
        refund
    });
});

// 5. ADMIN ONLY: View full passenger manifest
app.post('/api/admin/manifest', async (req, res) => {
    const { password } = req.body;
    if (!password || password !== process.env.ADMIN_PASSWORD) {
        return res.status(401).json({ error: 'Invalid Admin Password.' });
    }

    const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('row', { ascending: true })
        .order('col', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });

    const manifest = (data || []).map(t => ({
        ...t,
        seat: seatLabel(t.row, t.col),
        seatClass: t.row < FIRST_CLASS_ROWS ? 'First Class' : 'Economy'
    }));

    const totalRevenue = manifest.reduce((sum, t) => sum + Number(t.fare), 0);
    res.json({ manifest, totalRevenue });
});

// Local development listener (Vercel ignores this and uses module.exports)
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
}

const serverless = require('serverless-http');
module.exports = app;
module.exports.handler = serverless(app);
