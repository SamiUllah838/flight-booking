// Find tickets by Booking ID or Passenger Name
function findTickets(mode, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (mode === "id") {
    return tickets.filter(t => t.booking_id.toLowerCase() === q);
  }
  return tickets.filter(t => t.name.toLowerCase().includes(q));
}

// Render a table of matching tickets
function buildTableHtml(list, showCancelBtn) {
  if (!list.length) return "<p class='msg err'>No matching tickets found.</p>";

  let rows = list.map(t => {
    const action = showCancelBtn
      ? `<td><button class="primary danger" onclick="handleCancel(${t.id})">Cancel</button></td>`
      : "";
    return `<tr>
      <td><b>${t.booking_id}</b></td>
      <td>${escapeHtml(t.name)}</td>
      <td>${seatLabel(t.seat_row, t.seat_col)} (${className(t.seat_row)})</td>
      <td>${money(t.fare)}</td>
      ${action}
    </tr>`;
  }).join("");

  const actionHeader = showCancelBtn ? "<th>Action</th>" : "";
  return `<table>
    <thead><tr><th>ID</th><th>Passenger</th><th>Seat</th><th>Fare</th>${actionHeader}</tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

// TAB 3: Search button handler
function searchTickets() {
  const mode = document.getElementById("searchMode").value;
  const query = document.getElementById("searchInput").value;
  const matches = findTickets(mode, query);
  document.getElementById("searchResults").innerHTML = buildTableHtml(matches, false);
}

// TAB 4: Find button handler for cancellation
function findForCancel() {
  const mode = document.getElementById("cancelMode").value;
  const query = document.getElementById("cancelInput").value;
  const matches = findTickets(mode, query);
  document.getElementById("cancelResults").innerHTML = buildTableHtml(matches, true);
  showMsg("cancelMsg", "", true);
}

// Execute cancellation via Supabase RPC (20% fee, 80% refund)
async function handleCancel(ticketId) {
  await showLoadingBar("Cancelling");
  const { data, error } = await db.rpc("cancel_ticket", { p_ticket_id: ticketId });

  await loadTickets();
  renderSeatMap();

  if (error) return showMsg("cancelMsg", error.message, false);

  // Refresh the search list and display the refund breakdown
  findForCancel();
  document.getElementById("cancelResults").innerHTML += `
    <div class="refund-box">
      <b>Ticket Cancelled for ${escapeHtml(data.name)} (${data.booking_id})</b><br>
      Original Fare: ${money(data.fare)} | 
      Cancellation Fee (20%): ${money(data.fee)} | 
      <b>Refund Amount: ${money(data.refund)}</b>
    </div>`;
}
