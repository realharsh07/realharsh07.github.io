/* Load published portfolio content from Supabase, keeping the current page as fallback. */
(function () {
  const config = window.PORTFOLIO_SUPABASE_CONFIG || {};
  if (!window.supabase || !config.url || !config.anonKey) return;

  const client = window.supabase.createClient(config.url, config.anonKey);
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function text(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null ? "" : String(value);
    return node;
  }

  function safeHref(value) {
    if (!value) return "";
    try {
      const url = new URL(value, window.location.href);
      return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function externalLink(label, value) {
    const href = safeHref(value);
    if (!href) return null;
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  async function rows(table, options = {}) {
    let query = client.from(table).select("*").eq("published", true).order("display_order", { ascending: true });
    if (options.cleanup === true) query = query.eq("cleanup_required", false);
    const { data, error } = await query;
    return error ? [] : (data || []);
  }

  /* Certificates and resumes live in private buckets, so visitors get short-lived signed links.
     Storage RLS decides which files may be signed (published certificates, active resume). */
  const SIGNED_URL_SECONDS = 60 * 60;
  const REFRESH_MS = 50 * 60 * 1000;
  const signedLinks = [];

  function looksLikeFullUrl(value) {
    return /^https?:\/\//i.test(String(value || ""));
  }

  async function signedUrl(bucket, path, downloadName) {
    if (!path) return "";
    if (looksLikeFullUrl(path)) return safeHref(path);
    const options = downloadName ? { download: downloadName } : undefined;
    const { data, error } = await client.storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS, options);
    if (error || !data || !data.signedUrl) return "";
    return safeHref(data.signedUrl);
  }

  /* Remember a link so its signed URL can be renewed before it expires. */
  function trackLink(element, attribute, bucket, path, downloadName) {
    if (looksLikeFullUrl(path)) return;
    signedLinks.push({ element, attribute, bucket, path, downloadName });
  }

  async function refreshSignedLinks() {
    await Promise.allSettled(signedLinks.map(async (item) => {
      const url = await signedUrl(item.bucket, item.path, item.downloadName);
      if (url) item.element.setAttribute(item.attribute, url);
    }));
  }

  async function applySiteSettings() {
    const { data, error } = await client.from("site_settings").select("*").eq("id", 1).maybeSingle();
    if (error || !data) return;
    if (data.full_name) {
      const logo = $(".site-logo__name") || $(".site-logo");
      if (logo) logo.textContent = data.full_name;
      const heading = $(".hero-content h1");
      if (heading) {
        const name = text("span", "", data.full_name);
        heading.replaceChildren(document.createTextNode("Hi, I'm "), name);
      }
      document.title = `${data.full_name} | Portfolio`;
    }
    const tagline = $(".hero-content h2");
    if (tagline && data.tagline) tagline.textContent = data.tagline;
    const bio = $(".hero-description");
    if (bio && data.hero_bio) bio.textContent = data.hero_bio;
    if (data.avatar_url && safeHref(data.avatar_url)) {
      const hero = $(".hero-content");
      const heading = $(".hero-content h1");
      if (hero && heading) {
        let avatar = $(".hero-avatar", hero);
        if (!avatar) {
          avatar = document.createElement("img");
          avatar.className = "hero-avatar";
          avatar.loading = "lazy";
          heading.before(avatar);
        }
        avatar.src = safeHref(data.avatar_url);
        avatar.alt = data.full_name ? `${data.full_name} profile photo` : "Profile photo";
      }
    }
    if (data.email) {
      $$("a[href^='mailto:']").forEach((link) => {
        link.href = `mailto:${data.email}`;
      });
    }
  }

  async function applyAbout() {
    const items = await rows("about_me");
    if (!items.length) return;
    const container = $(".about-content");
    if (!container) return;
    $$("p:not(.about-label)", container).forEach((paragraph) => paragraph.remove());
    items.forEach((item) => {
      String(item.content || "").split(/\n\s*\n/).filter(Boolean).forEach((paragraph) => {
        container.append(text("p", "", paragraph));
      });
    });
  }

  async function applyEducation() {
    const items = await rows("education");
    if (!items.length) return;
    const list = $(".education-list");
    if (!list) return;
    list.replaceChildren();
    items.forEach((item) => {
      const card = text("article", "education-card", "");
      card.append(text("p", "education-level", item.field || "EDUCATION"));
      card.append(text("h3", "", item.degree));
      card.append(text("p", "education-institution", item.institution));
      const years = [item.start_year, item.end_year || (item.start_year ? "Present" : "")].filter(Boolean).join(" – ");
      if (years) card.append(text("p", "education-years", years));
      if (item.gpa_honors) card.append(text("p", "", item.gpa_honors));
      if (item.description) card.append(text("p", "", item.description));
      list.append(card);
    });
    document.dispatchEvent(new CustomEvent("portfolio:education-updated"));
  }

  async function applySkills() {
    const items = await rows("skills");
    if (!items.length) return;
    const grid = $(".skills-grid");
    if (!grid) return;
    const groups = new Map();
    items.forEach((item) => {
      const name = item.category || "Skills";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(item);
    });
    grid.replaceChildren();
    groups.forEach((skills, category) => {
      const card = text("article", "skill-card", "");
      card.append(text("h3", "", category));
      const tags = text("div", "skill-tags", "");
      skills.forEach((skill) => {
        const tag = text("span", "", skill.skill_name);
        if (skill.proficiency) tag.title = skill.proficiency;
        tags.append(tag);
      });
      card.append(tags);
      grid.append(card);
    });
  }

  async function applyProjects() {
    const items = await rows("projects");
    if (!items.length) return;
    const grid = $(".projects-grid");
    if (!grid) return;
    grid.replaceChildren();
    items.forEach((item) => {
      const card = text("article", "project-card", "");
      if (Array.isArray(item.tech_stack) && item.tech_stack.length) {
        card.append(text("p", "project-category", item.tech_stack.join(" · ")));
      }
      card.append(text("h3", "", item.title));
      card.append(text("p", "project-description", item.description));
      const links = text("div", "project-links", "");
      const demo = externalLink("View project", item.demo_url);
      const source = externalLink("Source code", item.github_url);
      if (demo) links.append(demo);
      if (source) links.append(source);
      if (links.childElementCount) card.append(links);
      if (item.thumbnail_url && safeHref(item.thumbnail_url)) {
        const image = document.createElement("img");
        image.src = safeHref(item.thumbnail_url);
        image.alt = `${item.title} preview`;
        image.loading = "lazy";
        card.prepend(image);
      }
      grid.append(card);
    });
  }

  async function applyExperience() {
    const items = await rows("experience");
    const section = $("#experience");
    if (!section) return;
    const nav = $(".main-navigation a[href='#experience']");
    if (!items.length) {
      section.hidden = true;
      if (nav) nav.hidden = true;
      return;
    }
    section.hidden = false;
    if (nav) nav.hidden = false;
    const list = $(".experience-list", section);
    list.replaceChildren();
    items.forEach((item) => {
      const card = text("article", "education-card", "");
      card.append(text("p", "education-level", item.activity_type || "EXPERIENCE"));
      card.append(text("h3", "", item.role_title));
      if (item.organization) card.append(text("p", "education-institution", item.organization));
      const period = [item.start_date, item.end_date || (item.start_date ? "Present" : "")].filter(Boolean).join(" – ");
      if (period) card.append(text("p", "", period));
      if (item.description) card.append(text("p", "", item.description));
      list.append(card);
    });
  }

  async function applyAchievements() {
    const items = await rows("achievements");
    if (!items.length) return;
    const grid = $(".achievements-grid");
    if (!grid) return;
    grid.replaceChildren();
    items.forEach((item) => {
      const card = text("article", "achievement-card", "");
      card.append(text("h3", "", item.title));
      if (item.organization) card.append(text("p", "", item.organization));
      if (item.achievement_date) card.append(text("p", "", item.achievement_date));
      if (item.description) card.append(text("p", "", item.description));
      if (item.badge_url && safeHref(item.badge_url)) {
        const image = document.createElement("img");
        image.src = safeHref(item.badge_url);
        image.alt = `${item.title} badge`;
        image.loading = "lazy";
        card.append(image);
      }
      grid.append(card);
    });
  }

  async function applyCertificates() {
    const items = await rows("certificates", { cleanup: true });
    if (!items.length) return;
    const grid = $("#certificates .certificates-grid");
    if (!grid) return;
    // Uploaded certificates are added after the built-in ones; a title already shown is skipped.
    const shownTitles = new Set($$(".certificate-card h3", grid).map((h) => h.textContent.trim().toLowerCase()));
    const fresh = items.filter((item) => !shownTitles.has(String(item.title || "").trim().toLowerCase()));
    const signed = await Promise.all(fresh.map((item) => signedUrl("certificates", item.file_path)));
    fresh.forEach((item, index) => {
      const fileUrl = signed[index];
      if (!fileUrl) return;
      const card = text("article", "certificate-card", "");
      let preview;
      if (item.file_type === "application/pdf") {
        preview = text("div", "certificate-preview", "");
        const frame = document.createElement("iframe");
        frame.src = fileUrl;
        frame.title = `${item.title} certificate`;
        preview.append(frame);
      } else {
        preview = document.createElement("button");
        preview.type = "button";
        preview.className = "certificate-preview";
        preview.setAttribute("data-full", fileUrl);
        preview.setAttribute("aria-label", `Enlarge ${item.title} certificate`);
        trackLink(preview, "data-full", "certificates", item.file_path);
        const image = document.createElement("img");
        image.src = fileUrl;
        image.alt = `${item.title} certificate`;
        image.loading = "lazy";
        preview.append(image);
      }
      const body = text("div", "certificate-body", "");
      if (item.issuer) body.append(text("p", "certificate-type", item.issuer));
      body.append(text("h3", "", item.title));
      if (item.description) body.append(text("p", "certificate-description", item.description));
      if (item.file_type === "application/pdf") {
        const open = externalLink("View certificate", fileUrl);
        if (open) {
          trackLink(open, "href", "certificates", item.file_path);
          body.append(open);
        }
      }
      card.append(preview, body);
      grid.append(card);
    });
  }

  async function applyResume() {
    const { data, error } = await client.from("resume_meta").select("*")
      .eq("is_active", true).eq("cleanup_required", false).maybeSingle();
    if (error || !data) return;
    const section = $("#resume");
    if (!section) return;
    const fileName = data.file_name || "resume.pdf";
    const [viewUrl, downloadUrl] = await Promise.all([
      signedUrl("resumes", data.file_path),
      signedUrl("resumes", data.file_path, fileName)
    ]);
    if (!viewUrl) return; // keep the static fallback if the resume could not be signed
    const heading = $(".resume-content h3", section);
    if (heading) heading.textContent = data.file_name || "My Resume";
    const description = $(".resume-content > p", section);
    if (description) description.textContent = data.version_label || "My latest resume in PDF format.";
    $$(".resume-actions a", section).forEach((link) => {
      const isDownload = link.hasAttribute("download");
      link.href = isDownload ? (downloadUrl || viewUrl) : viewUrl;
      if (isDownload) link.download = fileName;
      trackLink(link, "href", "resumes", data.file_path, isDownload ? fileName : undefined);
    });
  }

  async function applyContactLinks() {
    const items = await rows("contact_links");
    if (!items.length) return;
    const container = $(".contact-links");
    if (!container) return;
    // Keep the built-in app icons; a dashboard link with the same platform name updates its address.
    items.forEach((item) => {
      const href = safeHref(item.url);
      if (!href) return;
      const platform = String(item.platform || "").trim().toLowerCase();
      const existing = $$("a", container).find((a) => (a.getAttribute("aria-label") || "").toLowerCase() === platform);
      if (existing) {
        existing.href = href;
        return;
      }
      const link = externalLink(item.icon_name || item.platform, href);
      if (!link) return;
      link.className = "app-icon";
      link.setAttribute("aria-label", item.platform);
      container.append(link);
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await Promise.allSettled([
      applySiteSettings(), applyAbout(), applyEducation(), applySkills(), applyProjects(),
      applyExperience(), applyAchievements(), applyCertificates(), applyResume(), applyContactLinks()
    ]);
    // Signed links expire after an hour; renew them while the page stays open.
    if (signedLinks.length) window.setInterval(refreshSignedLinks, REFRESH_MS);
  });
})();
