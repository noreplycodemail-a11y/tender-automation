const form = document.getElementById("run-form");
const openButton = document.getElementById("open");

// Capture phase: dashboard.js ka purana Open handler nahi chalega
form.addEventListener("click", async (e) => {
  if (e.target !== openButton) return;
  e.stopPropagation();
  if (!form.reportValidity()) return;

  openButton.disabled = true;
  try {
    const res = await fetch("/api/browser/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const data = await res.json();
    if (!data.ok) alert(data.error);
    else form.password.value = "";
  } catch (err) {
    alert(err.message);
  } finally {
    openButton.disabled = false;
  }
}, true);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  openButton.click();
});