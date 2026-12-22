/**
 * Scrollbar on the right side: a line of code that types itself as the page is
 * scrolled. Click it to jump, or drag the block cursor. The wheel and the keyboard
 * work as always. On touch screens it only shows the place. Colours and sizes: css/code-scroll.css.
 */
document.addEventListener("DOMContentLoaded", function () {
  const START = "while (scrolling) { ";
  const STEPS = ["learn", "build", "improve", "practice", "create", "explore", "debug", "grow", "share", "repeat"]; // as many as fit
  const END = "} // Harshith Hari";
  const EDGE = 8;     // empty space above and below the line, as in the CSS

  const root = document.documentElement;
  const header = document.querySelector(".site-header");
  const strip = document.createElement("div");
  strip.className = "code-scroll";
  strip.setAttribute("aria-hidden", "true");
  document.body.append(strip);

  let cells = [], typed = -1, step = 0, tall = 0, asked = 0, grab = null;

  /** Writes the line so that it fills the height of the window. */
  function write() {
    strip.style.setProperty("--code-top", (header ? header.offsetHeight : 0) + "px");
    const height = strip.clientHeight;
    if (!height) { tall = 0; return; } // hidden: high-contrast mode or printing
    const letter = parseFloat(getComputedStyle(strip).fontSize) * 0.575; // smallest space for one letter
    // The address bar of a phone comes and goes: then the same words are only spaced a little differently.
    const same = cells.length ? (height - EDGE * 2) / cells.length / letter : 0;
    if (same > 0.96 && same < 1.25) {
      tall = height;
      space();
    } else {
      tall = height;
      const room = Math.floor((height - EDGE * 2) / letter) - 1; // one cell is for the cursor at the end
      let middle = "";
      STEPS.forEach(function (word) {
        const call = word + "(); ";
        if (START.length + middle.length + call.length + END.length <= room) middle += call;
      });
      const line = START + middle + END;
      const words = new Set();
      for (const match of line.matchAll(/\bwhile\b|\w+(?=\(\))/g)) {
        for (let i = 0; i < match[0].length; i++) words.add(match.index + i);
      }
      cells = Array.from(line + " ", function (letter, index) {
        const cell = document.createElement("span");
        cell.textContent = letter;
        if (words.has(index)) cell.className = "is-word";
        return cell;
      });
      space();
      strip.replaceChildren(...cells);
      typed = -1;
    }
    show();
  }

  /** Shares the height between the letters. */
  function space() {
    step = (tall - EDGE * 2) / cells.length;
    strip.style.setProperty("--code-step", step + "px");
  }

  function distance() { return Math.max(root.scrollHeight - window.innerHeight, 0); }

  /** Types or deletes letters until the cursor is where the page is. */
  function show() {
    asked = 0;
    if (!tall) return;
    const max = distance();
    const now = Math.round((max ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0) * (cells.length - 1));
    if (now === typed) return;
    cells.forEach(function (cell, index) {
      cell.classList.toggle("is-typed", index < now);
      cell.classList.toggle("is-cursor", index === now);
    });
    typed = now;
  }

  function ask() { if (!asked) asked = requestAnimationFrame(show); }

  /** Moves the page so that the cursor comes to this height on the screen. */
  function moveTo(y, behavior) {
    const top = strip.getBoundingClientRect().top + EDGE + step / 2;
    const part = (y - top) / (step * (cells.length - 1));
    window.scrollTo({ top: Math.min(Math.max(part, 0), 1) * distance(), behavior: behavior });
  }

  strip.addEventListener("pointerdown", function (event) {
    if (event.button !== 0 || !cells[typed]) return;
    event.preventDefault();
    const box = cells[typed].getBoundingClientRect();
    const away = event.clientY - (box.top + box.height / 2);
    grab = { shift: Math.abs(away) < 14 ? away : 0, from: event.clientY, moved: false };
    strip.setPointerCapture(event.pointerId);
    strip.classList.add("is-held");
    if (Math.abs(away) >= 14) moveTo(event.clientY, "auto"); // smooth, as the menu links
  });
  strip.addEventListener("pointermove", function (event) {
    if (!grab) return;
    if (!grab.moved && Math.abs(event.clientY - grab.from) < 3) return; // a click, not a drag
    grab.moved = true;
    moveTo(event.clientY - grab.shift, "instant");
  });
  strip.addEventListener("lostpointercapture", function () {
    grab = null;
    strip.classList.remove("is-held");
  });

  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", write);
  new ResizeObserver(ask).observe(document.body); // projects and certificates load later and make the page longer
  if (header) new ResizeObserver(write).observe(header);
  write();
});
