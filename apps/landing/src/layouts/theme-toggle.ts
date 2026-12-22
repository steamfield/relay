/** Wires the header's theme button. It stays invisible until this has run. */
const toggle = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");

if (toggle) {
  const root = document.documentElement;
  const show = () => toggle.setAttribute("aria-pressed", String(root.classList.contains("dark")));
  toggle.addEventListener("click", () => {
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    root.classList.toggle("light", !dark);
    show();
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // Storage is blocked, so the choice lasts for this visit.
    }
  });
  show();
  toggle.classList.remove("invisible");
}
