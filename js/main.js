// Switch between tabs
function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach(panel => {
    panel.classList.toggle("active", panel.id === tabName);
  });
}

// Setup all button clicks and interactive events
function setupEvents() {
  // Top navigation tabs
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Passenger count input on Book tab
  document.getElementById("passCount").addEventListener("input", renderPassengerForms);

  // Confirm Booking button
  document.getElementById("bookBtn").addEventListener("click", bookTickets);

  // Search tab button
  document.getElementById("searchBtn").addEventListener("click", searchTickets);

  // Cancel tab Find button
  document.getElementById("cancelSearchBtn").addEventListener("click", findForCancel);

  // Clicking a free seat on the Seats map jumps to Book tab and fills it in
  document.getElementById("seats").addEventListener("click", e => {
    if (!e.target.classList.contains("free")) return;
    const seatCode = e.target.dataset.seat;
    switchTab("book");

    // Fill the first empty seat box, or the first box
    const seatInputs = [...document.querySelectorAll(".p-seat")];
    const emptyBox = seatInputs.find(input => !input.value.trim()) || seatInputs[0];
    if (emptyBox) emptyBox.value = seatCode;
  });
}

// Start the application
async function init() {
  setupEvents();
  renderPassengerForms();
  await showLoadingBar("Loading Flight Data", 30, 10);
  const ok = await loadTickets();
  if (ok) {
    renderSeatMap();
  } else {
    alert("Could not connect to Supabase. Check your URL and Key in js/config.js.");
  }
}

init();
