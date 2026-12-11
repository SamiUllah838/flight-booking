// ===== PART 1 of tickets.js =====

// All active tickets (loaded from Supabase)
let tickets = [];

// ---------- helpers (from Test.h) ----------
function seatLabel(row, col) {
  return (row + 1) + String.fromCharCode(65 + col);   // e.g. "3D"
}

function calculateFare(row) {
  return row < FIRST_CLASS_ROWS ? FIRST_CLASS_FARE : ECONOMY_FARE;
}

function className(row) {
  return row < FIRST_CLASS_ROWS ? "First Class" : "Economy";
}

function money(n) {
  return "Rs. " + Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
}

// Names come from visitors, so never put them into HTML unescaped
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function showMsg(id, text, ok) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = "msg " + (ok ? "ok" : "err");
}

// Turns text like "3D" or "10a" into row/col. Returns null if invalid.
function parseSeat(text) {
  const m = /^(\d{1,2})([A-Za-z])$/.exec(text.trim());
  if (!m) return null;
  const row = parseInt(m[1], 10) - 1;
  const col = m[2].toUpperCase().charCodeAt(0) - 65;
  if (row < 0 || row >= PLANE_ROWS || col < 0 || col >= PLANE_COLS) return null;
  return { row, col };
}

function isBooked(row, col) {
  return tickets.some(t => t.seat_row === row && t.seat_col === col);
}

// ---------- load tickets from Supabase ----------
async function loadTickets() {
  const { data, error } = await db.from("tickets").select("*").order("id");
  if (error) {
    console.error(error);
    return false;
  }
  tickets = data;
  return true;
}

// ---------- seat map + summary ----------
function seatRowHtml(r) {
  let html = '<div class="seat-row"><span class="row-num">' + (r + 1) + "</span>";
  for (let c = 0; c < PLANE_COLS; c++) {
    const taken = isBooked(r, c);
    html += '<span class="seat ' + (taken ? "taken" : "free") + '" data-seat="' +
            seatLabel(r, c) + '">' + (taken ? "X" : String.fromCharCode(65 + c)) + "</span>";
    if (c === 2) html += '<span class="aisle"></span>';   // aisle after C
  }
  return html + "</div>";
}

function renderSeatMap() {
  let first = "", economy = "";
  for (let r = 0; r < PLANE_ROWS; r++) {
    if (r < FIRST_CLASS_ROWS) first += seatRowHtml(r);
    else economy += seatRowHtml(r);
  }
  document.getElementById("firstMap").innerHTML = first;
  document.getElementById("economyMap").innerHTML = economy;

  const total = PLANE_ROWS * PLANE_COLS;
  document.getElementById("sumTotal").textContent = total;
  document.getElementById("sumBooked").textContent = tickets.length;
  document.getElementById("sumFree").textContent = total - tickets.length;
}
// ===== PART 2 of tickets.js (paste below Part 1) =====

// One name + seat row per passenger (like your C++ "How many passengers?")
function renderPassengerForms() {
  const input = document.getElementById("passCount");
  const n = Math.min(Math.max(parseInt(input.value, 10) || 1, 1), 6);
  let html = "";
  for (let i = 1; i <= n; i++) {
    html += '<div class="passenger-form">' +
      '<input type="text" class="p-name" placeholder="Passenger ' + i + ' name">' +
      '<input type="text" class="p-seat" placeholder="Seat (e.g. 3D)" maxlength="3">' +
      "</div>";
  }
  document.getElementById("passengerForms").innerHTML = html;
}

// Boarding pass (HTML version of generateBoardingPass)
function renderBoardingPasses(list) {
  document.getElementById("passes").innerHTML = list.map(t =>
    '<div class="pass"><h4>FLIGHT BOARDING PASS</h4>' +
    "<b>Passenger :</b> " + escapeHtml(t.name) + "<br>" +
    "<b>Booking ID:</b> " + t.booking_id + "<br>" +
    "<b>Seat      :</b> " + seatLabel(t.seat_row, t.seat_col) + "<br>" +
    "<b>Class     :</b> " + className(t.seat_row) + "<br>" +
    "<b>Fare      :</b> " + money(t.fare) + "</div>"
  ).join("");
}

// Validate the form, then book through the Supabase function
async function bookTickets() {
  const names = [...document.querySelectorAll(".p-name")].map(i => i.value.trim());
  const seatTexts = [...document.querySelectorAll(".p-seat")].map(i => i.value);
  const rows = [], cols = [];

  for (let i = 0; i < names.length; i++) {
    const n = i + 1;
    if (!names[i]) return showMsg("bookMsg", "Name of passenger " + n + " cannot be empty.", false);

    const s = parseSeat(seatTexts[i]);
    if (!s) return showMsg("bookMsg", "Invalid seat for passenger " + n + ". Rows 1-10, columns A-F.", false);
    if (isBooked(s.row, s.col)) return showMsg("bookMsg", "Seat " + seatLabel(s.row, s.col) + " is already booked.", false);
    if (rows.some((r, j) => r === s.row && cols[j] === s.col))
      return showMsg("bookMsg", "You selected seat " + seatLabel(s.row, s.col) + " twice.", false);

    rows.push(s.row);
    cols.push(s.col);
  }

  const btn = document.getElementById("bookBtn");
  btn.disabled = true;
  showMsg("bookMsg", "", true);
  await showLoadingBar("Booking");

  const { data, error } = await db.rpc("book_tickets", {
    p_names: names, p_rows: rows, p_cols: cols
  });
  btn.disabled = false;

  await loadTickets();      // refresh either way (someone else may have booked)
  renderSeatMap();
  if (error) return showMsg("bookMsg", error.message, false);

  const total = data.reduce((sum, t) => sum + Number(t.fare), 0);
  showMsg("bookMsg", "Booking successful! Group Booking ID: " + data[0].booking_id +
          " | Total: " + money(total), true);
  renderBoardingPasses(data);
  renderPassengerForms();
}