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

  document.querySelectorAll(".skill-card, .project-card, .resume-card")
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
 * Education path animation: when the section scrolls into view, a glowing dot
 * travels up the line from Primary (bottom) to Integrated MCA (top),
 * lighting up each school as it passes. Plays once.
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

  function cards() {
    return Array.from(list.querySelectorAll(".education-card"));
  }

  // Vertical centre of each card's dot, measured inside the list.
  function dotCentre(card) {
    const dotTop = parseFloat(getComputedStyle(card, "::before").top) || 0;
    return card.offsetTop + dotTop + 6;
  }

  function showFinished() {
    const all = cards();
    all.forEach(function (card) { card.classList.add("is-reached"); });
    if (all.length) {
      const top = parseFloat(getComputedStyle(list, "::before").top) || 0;
      const lineBottom = parseFloat(getComputedStyle(list, "::before").bottom) || 0;
      const bottom = list.clientHeight - lineBottom;
      progress.style.top = top + "px";
      progress.style.height = Math.max(0, bottom - top) + "px";
    }
    traveler.classList.remove("is-moving");
  }

  function play() {
    const all = cards();
    if (all.length < 1) {
      showFinished();
      return;
    }

    const centres = all.map(dotCentre);
    // Start at the very bottom end of the line, below Primary.
    const lineBottom = parseFloat(getComputedStyle(list, "::before").bottom) || 0;
    const start = list.clientHeight - lineBottom;
    // Finish at the very top end of the line, above Integrated MCA.
    const end = parseFloat(getComputedStyle(list, "::before").top) || 0;
    const duration = 900 * all.length;         // about 0.9 s per step
    let startTime = null;

    traveler.classList.add("is-moving");

    function ease(t) {
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }

    function frame(now) {
      if (startTime === null) {
        startTime = now;
      }
      const t = Math.min(1, (now - startTime) / duration);
      const y = start + (end - start) * ease(t);

      traveler.style.top = y + "px";
      progress.style.top = y + "px";
      progress.style.height = (start - y) + "px";

      all.forEach(function (card, index) {
        if (y <= centres[index] + 1) {
          card.classList.add("is-reached");
        }
      });

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        showFinished();
      }
    }

    requestAnimationFrame(frame);
  }

  const observer = new IntersectionObserver(function (entries) {
    if (!played && entries.some(function (entry) { return entry.isIntersecting; })) {
      played = true;
      observer.disconnect();
      play();
    }
  }, { threshold: 0.35 });

  observer.observe(list);

  // Keep the filled line in place if the window is resized after playing.
  window.addEventListener("resize", function () {
    if (played && !traveler.classList.contains("is-moving")) {
      showFinished();
    }
  });

  // If the education list is rebuilt from the dashboard data, show it finished.
  document.addEventListener("portfolio:education-updated", function () {
    if (!list.contains(progress)) {
      list.append(progress, traveler);
    }
    if (played) {
      showFinished();
    }
  });
}

function setupTheme() {
  const themeToggle = document.getElementById("theme-toggle");
  const STORAGE_KEY = "portfolio-theme";

  if (!themeToggle) {
    return;
  }

  // Icon-only buttons (public page) keep their SVG icons; others show text.
  const iconOnly = themeToggle.hasAttribute("data-icon-only");

  function updateThemeButton(theme) {
    const nextTheme = theme === "dark" ? "light" : "dark";
    const label = `Switch to ${nextTheme} theme`;

    if (!iconOnly) {
      themeToggle.textContent = label;
    }

    themeToggle.setAttribute("aria-label", label);
    themeToggle.setAttribute("title", label);
    themeToggle.setAttribute("aria-pressed", String(theme === "light"));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
    updateThemeButton(theme);
  }

  applyTheme(document.documentElement.getAttribute("data-theme") || "dark");

  // Follow the visitor's device (light/dark) live, until they choose with the button.
  const devicePrefersLight = window.matchMedia("(prefers-color-scheme: light)");
  devicePrefersLight.addEventListener("change", function (event) {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      // Storage unavailable: just follow the device.
    }
    if (saved !== "dark" && saved !== "light") {
      applyTheme(event.matches ? "light" : "dark");
    }
  });

  themeToggle.addEventListener("click", function () {
    const activeTheme = document.documentElement.getAttribute("data-theme");
    const newTheme = activeTheme === "dark" ? "light" : "dark";

    applyTheme(newTheme);

    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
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
