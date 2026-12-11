// Shows the progress bar at the top of the page.
// Usage: await showLoadingBar("Booking");
function showLoadingBar(label = "Loading", totalSteps = 50, delayMs = 15) {
  const box = document.getElementById("loader");
  const fill = document.getElementById("barFill");
  const text = document.getElementById("loaderLabel");
  box.classList.remove("hidden");

  return new Promise(resolve => {
    let i = 0;
    const timer = setInterval(() => {
      const pct = Math.round((i / totalSteps) * 100);
      fill.style.width = pct + "%";
      text.textContent = label + " " + pct + "%";
      if (i >= totalSteps) {
        clearInterval(timer);
        text.textContent = "Done!";
        setTimeout(() => {
          box.classList.add("hidden");
          resolve();
        }, 250);
      }
      i++;
    }, delayMs);
  });
}