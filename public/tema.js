/* Aplica o tema salvo (claro/escuro) antes da primeira pintura.
   Sem escolha salva, claro. */
(function () {
  var tema = null;
  try { tema = localStorage.getItem("np3d_theme"); } catch (e) { /* sem armazenamento */ }
  if (tema === "system") {
    tema = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } else if (tema !== "dark") {
    tema = "light";
  }
  document.documentElement.setAttribute("data-theme", tema);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tema === "light" ? "#E9E6F5" : "#171029");
})();
