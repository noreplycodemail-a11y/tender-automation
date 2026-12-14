const root = document.documentElement;
if (localStorage.getItem("navMin") === "1") root.classList.add("nav-min");
document.getElementById("nav-toggle")?.addEventListener("click", () => {
  localStorage.setItem("navMin", root.classList.toggle("nav-min") ? "1" : "0");
});