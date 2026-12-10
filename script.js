// Basic site script
document.addEventListener("DOMContentLoaded", () => {
  // Set footer year
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Placeholder: replace with real data fetching/updating logic.
  // Example:
  // async function refreshMetrics() {
  //   const res = await fetch("/api/metrics");
  //   const data = await res.json();
  //   document.getElementById("metric-ph").textContent = data.ph;
  // }
});
