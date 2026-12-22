/**
 * Main website JavaScript.
 * - Dark and light theme toggle
 * - Mobile navigation menu
 * - Highlights the navigation link for the section on screen
 */

document.addEventListener("DOMContentLoaded", function () {
  setupTheme();
  setupMobileMenu();
  setupActiveNavigation();
  setupEducationTimeline();
  setupAutoReveal();
  setupScrollReveal();
  setupScrollProgress();
});

/**
 * Marks section titles and cards so they rise into view on scroll.
 * (Education cards are left alone: the timeline animates them.)
 */
function setupAutoReveal() {
  const headerParts = document.querySelectorAll(
    "main section:not(#hero):not(#about) [class$='-header'] > *"
  );
  headerParts.forEach(function (el) {
    el.setAttribute("data-reveal", "up");
    if (el.tagName === "H2") {
      el.classList.add("title-line");
    }
  });

  const aboutTitle = document.querySelector("#about h2");
  if (aboutTitle) {
    aboutTitle.classList.add("title-line");
  }

  document.querySelectorAll(".skill-card, .project-card")
    .forEach(function (el) { el.setAttribute("data-reveal", "up"); });

  document.querySelectorAll(".certificate-card, .contact-links > *")
    .forEach(function (el) { el.setAttribute("data-reveal", "zoom"); });
}

/** Thin gold bar at the top that fills as you scroll down the page. */
function setupScrollProgress() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !document.getElementById("hero")) {
    return; // also skipped on the dashboard page
  }

  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.prepend(bar);

  let ticking = false;
  function update() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    bar.style.transform = "scaleX(" + progress + ")";
    ticking = false;
  }

  window.addEventListener("scroll", function () {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }, { passive: true });
  window.addEventListener("resize", update);
  update();
}

/**
 * Slide-in on scroll: elements marked data-reveal="left" or "right"
 * glide in when they first come into view (used in About Me).
 * Items in the same group arrive one after another.
 */
function setupScrollReveal() {
  const items = Array.from(document.querySelectorAll("[data-reveal]"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!items.length || reduceMotion || !("IntersectionObserver" in window)) {
    return;
  }

  // Stagger cards that sit in the same list.
  items.forEach(function (item) {
    const siblings = Array.from(item.parentElement.children).filter(function (el) {
      return el.hasAttribute("data-reveal");
    });
    const index = siblings.indexOf(item);
    if (siblings.length > 1 && index > 0) {
      item.style.transitionDelay = (index * 0.12) + "s";
    }
  });

  document.documentElement.classList.add("reveal-ready");

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) {
        return;
      }
      const item = entry.target;
      item.classList.add("is-visible");
      observer.unobserve(item);

      // Once it has arrived, hand control back to the normal hover effects.
      window.setTimeout(function () {
        item.removeAttribute("data-reveal");
        item.classList.remove("is-visible");
        item.style.transitionDelay = "";
      }, 1400);
    });
  }, { threshold: 0.2 });

  items.forEach(function (item) {
    observer.observe(item);
  });
}

/**
 * Education road: when the section scrolls into view the line draws itself from
 * Integrated MCA to Primary, and each step comes in together with the line. Plays once.
 */
function setupEducationTimeline() {
  const list = document.querySelector(".education-list");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!list || reduceMotion || !("IntersectionObserver" in window)) {
    return;
  }

  const progress = document.createElement("span");
  progress.className = "timeline-progress";
  progress.setAttribute("aria-hidden", "true");
  const traveler = document.createElement("span");
  traveler.className = "timeline-traveler";
  traveler.setAttribute("aria-hidden", "true");
  list.append(progress, traveler);
  list.classList.add("timeline-ready");

  let played = false;
  let frameId = 0;

  function cards() {
    return Array.from(list.querySelectorAll(".education-card"));
  }

  /** Draws the line up to `front` (0 to 1) and brings in the steps it has passed. */
  function draw(front) {
    const all = cards();
    const row = all.length > 1 && all[0].offsetTop === all[1].offsetTop; // side by side?
    const length = row ? list.clientWidth : list.clientHeight;
    const at = front * length;

    list.classList.toggle("timeline-row", row);
    progress.style.clipPath = row
      ? "inset(0 " + (100 - front * 100) + "% 0 0)"
      : "inset(0 0 " + (100 - front * 100) + "% 0)";
    traveler.style.left = (row ? at - 7 : 0) + "px";
    traveler.style.top = (row ? all[0].offsetTop : at) + "px";

    all.forEach(function (card) {
      const start = row ? card.offsetLeft : card.offsetTop;
      const size = row ? card.offsetWidth : card.offsetHeight;
      const passed = Math.max(0, Math.min(1, (at - start) / (size * 0.85)));
      card.style.setProperty("--p", passed.toFixed(3));
      card.classList.toggle("is-reached", at > start);
      card.classList.toggle("is-shown", passed === 1);
    });
  }

  function finish() {
    cancelAnimationFrame(frameId);
    draw(1);
    traveler.classList.remove("is-moving");
  }

  function play() {
    const duration = 550 * cards().length;
    let startTime = null;
    traveler.classList.add("is-moving");

    frameId = requestAnimationFrame(function frame(now) {
      if (startTime === null) {
        startTime = now;
      }
      const t = Math.min(1, (now - startTime) / duration);
      if (t === 1) {
        finish();
        return;
      }
      draw(t * (1.25 - 0.25 * t)); // steady, easing off a little at the end
      frameId = requestAnimationFrame(frame);
    });
  }

  draw(0);

  const observer = new IntersectionObserver(function (entries) {
    if (entries.some(function (entry) { return entry.isIntersecting; })) {
      played = true;
      observer.disconnect();
      play();
    }
  }, { threshold: 0.35 });

  observer.observe(list);

  window.addEventListener("resize", function () {
    if (!traveler.classList.contains("is-moving")) {
      draw(played ? 1 : 0);
    }
  });

  // The steps were rebuilt from the dashboard data.
  document.addEventListener("portfolio:education-updated", function () {
    list.append(progress, traveler);
    if (played) {
      finish();
    } else {
      draw(0);
    }
  });
}

function setupTheme() {
  const themeToggle = document.getElementById("theme-toggle");
  const STORAGE_KEY = "portfolio-theme";
  const THEMES = ["dark", "light", "loki"]; // order the button steps through
  const NAMES = { dark: "dark", light: "light", loki: "Loki green" };

  function themeAfter(theme) {
    return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  }

  if (!themeToggle) {
    return;
  }

  // Icon-only buttons (public page) keep their SVG icons; others show text.
  const iconOnly = themeToggle.hasAttribute("data-icon-only");

  function updateThemeButton(theme) {
    const label = `Switch to ${NAMES[themeAfter(theme)]} theme`;

    if (!iconOnly) {
      themeToggle.textContent = label;
    }

    themeToggle.setAttribute("aria-label", label);
    themeToggle.setAttribute("title", label);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme === "light" ? "light" : "dark";
    updateThemeButton(theme);
  }

  let current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current);

  // The Loki helmet is fetched quietly once the page is ready, so it never makes a click wait.
  const helmet = new Image();
  helmet.alt = "";
  window.addEventListener("load", function () {
    if (document.getElementById("hero")) { // not needed on the dashboard page
      helmet.src = "assets/loki-helmet-front.webp";
      helmet.decode().catch(function () { /* without the picture the theme still changes */ });
    }
  });

  /** The theme is there on the click itself; the helmet bursts past in half a second (css/code-hero.css). */
  function flashHelmet(showTheme) {
    const root = document.documentElement;
    const flash = document.createElement("div");
    flash.className = "loki-flash";
    flash.setAttribute("aria-hidden", "true");
    flash.append(helmet);
    root.classList.add("theme-now"); // no slow colour fades this time
    showTheme();
    document.body.append(flash);
    const done = function () { flash.remove(); root.classList.remove("theme-now"); };
    flash.addEventListener("animationend", done);
    window.setTimeout(done, 1000);
  }

  themeToggle.addEventListener("click", function () {
    if (document.querySelector(".loki-flash")) {
      return; // the helmet is on screen: wait the moment it takes
    }

    const newTheme = themeAfter(current);
    current = newTheme; // remembered at once, so quick clicks never repeat a theme
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const showTheme = function () { applyTheme(newTheme); };

    if (newTheme === "loki" && !still && helmet.naturalWidth) {
      flashHelmet(showTheme);
    } else if (document.startViewTransition && !still) {
      const spot = themeToggle.getBoundingClientRect();
      const x = spot.left + spot.width / 2;
      const y = spot.top + spot.height / 2;
      const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const change = document.startViewTransition(showTheme);
      change.ready.then(function () {
        document.documentElement.animate(
          { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
          { duration: 450, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
        );
      }).catch(function () { /* a faster second click skips the effect */ });
    } else {
      showTheme();
    }

    try {
      sessionStorage.setItem(STORAGE_KEY, newTheme); // kept while this tab is open
    } catch (error) {
      // Theme still works even if browser storage is unavailable.
    }
  });
}

function setupMobileMenu() {
  const header = document.querySelector(".site-header");
  const menuButton = document.getElementById("menu-toggle");
  const navigation = document.getElementById("main-navigation");

  if (!header || !menuButton || !navigation) {
    return;
  }

  function setMenu(open) {
    header.classList.toggle("is-menu-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }

  menuButton.addEventListener("click", function () {
    setMenu(menuButton.getAttribute("aria-expanded") !== "true");
  });

  // Close after choosing a section.
  navigation.addEventListener("click", function (event) {
    if (event.target.closest("a")) {
      setMenu(false);
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && header.classList.contains("is-menu-open")) {
      setMenu(false);
      menuButton.focus();
    }
  });

  // Close when tapping outside the header.
  document.addEventListener("click", function (event) {
    if (header.classList.contains("is-menu-open") && !header.contains(event.target)) {
      setMenu(false);
    }
  });

  // Reset when the window becomes wide enough for the full navigation.
  const wide = window.matchMedia("(min-width: 960px)");
  wide.addEventListener("change", function (event) {
    if (event.matches) {
      setMenu(false);
    }
  });
}

function setupActiveNavigation() {
  const links = Array.from(document.querySelectorAll(".main-navigation a[href^='#']"));

  if (!links.length || !("IntersectionObserver" in window)) {
    return;
  }

  const linkById = new Map();
  links.forEach(function (link) {
    linkById.set(link.getAttribute("href").slice(1), link);
  });

  const sections = Array.from(document.querySelectorAll("main section[id]"))
    .filter(function (section) {
      return linkById.has(section.id);
    });

  function setActive(id) {
    links.forEach(function (link) {
      const isActive = link === linkById.get(id);
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  // A section counts as "current" when it crosses the middle of the screen.
  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        setActive(entry.target.id);
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });

  sections.forEach(function (section) {
    observer.observe(section);
  });
}
