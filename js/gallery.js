/**
 * Certificate gallery: click a certificate picture to see it larger.
 * Works for the built-in certificates and ones added later from the dashboard.
 */
document.addEventListener("DOMContentLoaded", function () {
  const grid = document.querySelector(".certificates-grid");
  const dialog = document.getElementById("certificate-lightbox");

  if (!grid || !dialog || typeof dialog.showModal !== "function") {
    return;
  }

  const image = dialog.querySelector(".lightbox__image");
  const caption = dialog.querySelector(".lightbox__caption");
  const closeButton = dialog.querySelector(".lightbox__close");
  let lastTrigger = null;

  grid.addEventListener("click", function (event) {
    const trigger = event.target.closest(".certificate-preview[data-full]");
    if (!trigger) {
      return;
    }

    const card = trigger.closest(".certificate-card");
    const title = card ? card.querySelector("h3") : null;
    const type = card ? card.querySelector(".certificate-type") : null;
    const thumbnail = trigger.querySelector("img");

    image.src = trigger.getAttribute("data-full");
    image.alt = thumbnail ? thumbnail.alt : "Certificate";
    caption.textContent = [title && title.textContent, type && type.textContent]
      .filter(Boolean)
      .map(function (text) { return text.trim(); })
      .join(" · ");

    lastTrigger = trigger;
    dialog.showModal();
    closeButton.focus();
  });

  closeButton.addEventListener("click", function () {
    dialog.close();
  });

  // Clicking the dark area around the picture closes it.
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener("close", function () {
    image.removeAttribute("src");
    if (lastTrigger) {
      lastTrigger.focus();
    }
  });
});
