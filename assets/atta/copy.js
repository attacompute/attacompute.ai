// Copy buttons: data-copy="<element id>" copies that element's text; data-copy-value copies a literal.
// The role="status" sibling is both the visible confirmation and the screen-reader announcement.
const timers = new WeakMap();

function legacyCopy(text) {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  const focused = document.activeElement;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    focused?.focus({ preventScroll: true });
  }
}

function report(button, ok) {
  const tip = button.parentElement.querySelector("[role=status]");
  clearTimeout(timers.get(button));
  button.dataset.state = ok ? "copied" : "failed";
  if (tip) {
    tip.textContent = "";
    requestAnimationFrame(() => (tip.textContent = ok ? "Copied" : "Copy failed"));
  }
  timers.set(
    button,
    setTimeout(() => {
      delete button.dataset.state;
      if (tip) tip.textContent = "";
    }, 1800)
  );
}

export function initCopyButtons() {
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy], [data-copy-value]");
    if (!button) return;
    const text = button.dataset.copyValue ?? document.getElementById(button.dataset.copy)?.innerText.trim();
    if (!text) return;
    let ok;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopy(text);
    }
    report(button, ok);
  });
}
