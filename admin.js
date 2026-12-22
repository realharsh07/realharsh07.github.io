/** Private portfolio editor. Supabase RLS remains the source of authorization. */
(function () {
  const OWNER_USER_ID = "0e7a8ea1-bfec-4292-9ec7-0d5b22bad938";
  const TABLES = {
    site_settings: {
      label: "Site settings", single: true, keyValue: 1,
      fields: [
        ["full_name", "Your name", "text", true],
        ["tagline", "Headline", "text", true],
        ["hero_bio", "Short introduction", "textarea", true],
        ["avatar_url", "Profile image URL", "url", false],
        ["email", "Public contact email", "email", true]
      ]
    },
    about_me: {
      label: "About", fields: [
        ["content", "About text", "textarea", true],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    education: {
      label: "Education", fields: [
        ["institution", "School or institution", "text", true],
        ["degree", "Degree or level", "text", true],
        ["field", "Field of study", "text", false],
        ["start_year", "Start year", "number", false],
        ["end_year", "End year", "number", false],
        ["gpa_honors", "GPA or honors", "text", false],
        ["description", "Description", "textarea", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    skills: {
      label: "Skills", fields: [
        ["skill_name", "Skill", "text", true],
        ["category", "Category", "text", false],
        ["proficiency", "Proficiency (optional)", "text", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    projects: {
      label: "Projects", fields: [
        ["title", "Project name", "text", true],
        ["description", "Description", "textarea", true],
        ["tech_stack", "Tools or technologies (separate with commas)", "tags", true],
        ["demo_url", "Project link", "url", false],
        ["github_url", "GitHub link", "url", false],
        ["thumbnail_url", "Image URL", "url", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    achievements: {
      // The public page now shows achievements inside "Achievements & Certificates",
      // built from the Certificates list. This list is kept only for old entries.
      label: "Achievements (old list, not shown on site)", hidden: true, fields: [
        ["title", "Achievement", "text", true],
        ["organization", "Organization", "text", false],
        ["achievement_date", "Date", "date", false],
        ["description", "Description", "textarea", false],
        ["badge_url", "Image or badge URL", "url", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    certificates: {
      label: "Certificates", bucket: "certificates", fields: [
        ["title", "Certificate name", "text", true],
        ["issuer", "Issued by", "text", false],
        ["issue_date", "Issue date", "date", false],
        ["category", "Category", "text", false],
        ["description", "Description", "textarea", false],
        ["file_path", "File path in Supabase Storage", "text", true],
        ["file_type", "File type (for example application/pdf)", "text", true],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    experience: {
      label: "Experience", fields: [
        ["role_title", "Role or activity", "text", true],
        ["organization", "Organization", "text", false],
        ["activity_type", "Type", "text", false],
        ["start_date", "Start date", "date", false],
        ["end_date", "End date", "date", false],
        ["description", "Description", "textarea", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    },
    resume_meta: {
      label: "Resume", bucket: "resumes", fields: [
        ["file_name", "Resume file name", "text", true],
        ["file_path", "File path in Supabase Storage", "text", true],
        ["file_size", "File size in bytes (optional)", "number", false],
        ["version_label", "Version label", "text", false]
      ]
    },
    contact_links: {
      label: "Contact links", fields: [
        ["platform", "Platform", "text", true],
        ["url", "Link", "url", true],
        ["icon_name", "Icon or emoji (optional)", "text", false],
        ["display_order", "Display order", "number", true, 0],
        ["published", "Show this on the public portfolio", "checkbox", false, false]
      ]
    }
  };

  const $ = (id) => document.getElementById(id);
  const config = window.PORTFOLIO_SUPABASE_CONFIG || {};
  const configPanel = $("config-panel");
  const loginPanel = $("login-panel");
  const dashboard = $("dashboard");
  const managerPanel = $("manager-panel");
  const message = $("admin-message");
  let client;
  let currentTable = "";
  let currentRecord = null;
  let records = [];
  let rejectedAccount = false;
  let pendingUploadPath = "";

  function setMessage(text, kind) {
    message.textContent = text || "";
    message.className = "admin-message" + (kind ? " admin-message--" + kind : "");
  }

  function showSignedOut() {
    loginPanel.hidden = false;
    dashboard.hidden = true;
    managerPanel.hidden = true;
    $("overview-panel").hidden = false;
  }

  function showSignedIn(session) {
    loginPanel.hidden = true;
    dashboard.hidden = false;
    $("overview-panel").hidden = false;
    $("account-email").textContent = session.user.email || "Portfolio owner";
    setMessage("You are signed in as the portfolio owner.", "success");
    refreshTables();
  }

  if (!config.url || !config.anonKey) {
    configPanel.hidden = false;
    loginPanel.hidden = true;
    setMessage("Setup is needed before this dashboard can connect.", "info");
    return;
  }

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    setMessage("The Supabase library did not load. Check your internet connection and reload.", "error");
    return;
  }

  client = window.supabase.createClient(config.url, config.anonKey);

  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("login-button");
    const form = new FormData(event.currentTarget);
    button.disabled = true;
    setMessage("Signing in…", "info");
    const { error } = await client.auth.signInWithPassword({
      email: form.get("email"), password: form.get("password")
    });
    button.disabled = false;
    if (error) setMessage(error.message, "error");
  });

  $("sign-out-button").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) setMessage(error.message, "error");
  });
  $("refresh-button").addEventListener("click", refreshTables);
  $("back-button").addEventListener("click", () => {
    managerPanel.hidden = true;
    $("overview-panel").hidden = false;
  });
  $("add-record-button").addEventListener("click", () => showForm(null));
  $("cancel-form-button").addEventListener("click", () => {
    $("record-form").hidden = true;
    currentRecord = null;
  });
  $("record-form").addEventListener("submit", saveRecord);

  async function refreshTables() {
    const container = $("table-cards");
    container.replaceChildren();
    for (const [table, meta] of Object.entries(TABLES)) {
      if (meta.hidden) continue;
      const card = document.createElement("article");
      card.className = "admin-table-card";
      const title = document.createElement("h3");
      title.textContent = meta.label;
      const count = document.createElement("p");
      count.className = "admin-table-card__count";
      count.textContent = "Loading…";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button--secondary";
      button.textContent = meta.single ? "Edit site details" : "Manage items";
      button.addEventListener("click", () => openTable(table));
      card.append(title, count, button);
      container.append(card);
      let query = client.from(table).select("*", { count: "exact", head: true });
      if (meta.single) query = query.eq("id", meta.keyValue);
      const { count: total, error } = await query;
      count.textContent = error ? "Unavailable" : `${total ?? 0} ${meta.single ? "saved settings" : "items"}`;
    }
  }

  async function openTable(table) {
    currentTable = table;
    currentRecord = null;
    const meta = TABLES[table];
    $("overview-panel").hidden = true;
    managerPanel.hidden = false;
    $("manager-title").textContent = meta.label;
    const helpByTable = {
      certificates: "Certificates you publish appear in \"Achievements & Certificates\" on your site, after the four built-in ones. Use a picture (JPG, PNG or WebP) so visitors can click to enlarge it. To fix a name, click Edit.",
      resume_meta: "Upload a PDF, then click Make active to show it to visitors. Only one resume is active at a time; the active one cannot be deleted.",
      contact_links: "A link whose Platform matches an existing icon (LinkedIn, Instagram or Email) updates that icon's address."
    };
    $("manager-help").textContent = helpByTable[table] || (meta.bucket
      ? "Published items appear on the public site. File uploads are saved to the matching Supabase Storage folder. Saving a published edit updates the public page."
      : "Published items appear on the public site. Draft items stay private. Saving changes to a published item updates the public page.");
    $("add-record-button").textContent = meta.single ? "Edit site details" : "Add item";
    $("record-form").hidden = true;
    await loadRecords();
    managerPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadRecords() {
    const list = $("record-list");
    list.textContent = "Loading…";
    let query = client.from(currentTable).select("*").limit(100);
    const meta = TABLES[currentTable];
    if (meta.single) query = query.eq("id", meta.keyValue);
    const { data, error } = await query;
    if (error) {
      list.textContent = `Could not load items: ${error.message}`;
      return;
    }
    records = data || [];
    renderRecords();
    if (meta.single && records.length) $("add-record-button").textContent = "Edit site details";
    if (meta.single && !records.length) $("add-record-button").textContent = "Add site details";
  }

  function recordHeading(table, record) {
    const candidates = ["full_name", "title", "skill_name", "institution", "role_title", "platform", "file_name", "content"];
    const key = candidates.find((name) => record[name]);
    const value = key ? String(record[key]) : "Portfolio record";
    return value.length > 96 ? value.slice(0, 93) + "…" : value;
  }

  function renderRecords() {
    const list = $("record-list");
    list.replaceChildren();
    if (!records.length) {
      const empty = document.createElement("p");
      empty.className = "admin-empty-state";
      empty.textContent = currentTable === "site_settings"
        ? "Your site details are not filled in yet. Click Add site details to begin."
        : "No items yet. Click Add item to create the first one.";
      list.append(empty);
      return;
    }
    records.forEach((record) => {
      const card = document.createElement("article");
      card.className = "admin-record-card";
      const copy = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = recordHeading(currentTable, record);
      const status = document.createElement("p");
      status.className = "admin-muted";
      if (record.cleanup_required) status.textContent = "Being deleted — hidden from visitors";
      else if ("published" in record) status.textContent = record.published ? "Published on portfolio" : "Draft — private";
      else if ("is_active" in record) status.textContent = record.is_active ? "Active resume" : "Inactive resume";
      else status.textContent = "Saved";
      copy.append(title, status);
      const actions = document.createElement("div");
      actions.className = "admin-manager-actions";
      actions.append(makeButton("Edit", "button button--secondary", () => showForm(record)));
      if ("published" in record && !record.cleanup_required) {
        actions.append(makeButton(record.published ? "Unpublish" : "Publish", "button button--secondary", () => setPublished(record)));
      }
      if (currentTable === "resume_meta" && !record.is_active && !record.cleanup_required) {
        actions.append(makeButton("Make active", "button button--secondary", () => activateResume(record)));
      }
      if (record.cleanup_required) {
        actions.append(makeButton("Retry delete", "button button--danger", () => deleteRecord(record, true)));
      } else if (!TABLES[currentTable].single) {
        actions.append(makeButton("Delete", "button button--danger", () => deleteRecord(record, false)));
      }
      card.append(copy, actions);
      list.append(card);
    });
  }

  function makeButton(label, className, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
  }

  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
  const ALLOWED_TYPES = {
    certificates: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    resume_meta: ["application/pdf"]
  };

  function uploadProblem(file) {
    const allowed = ALLOWED_TYPES[currentTable] || [];
    if (!allowed.includes(fileContentType(file))) {
      return currentTable === "resume_meta"
        ? "Please choose a PDF file for your resume."
        : "Please choose a PDF, JPG, PNG or WebP file.";
    }
    if (file.size > MAX_UPLOAD_BYTES) return "This file is larger than 10 MB. Please choose a smaller file.";
    return "";
  }

  function fileContentType(file) {
    if (file.type) return file.type;
    const extension = file.name.split(".").pop().toLowerCase();
    return ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" })[extension] || "application/octet-stream";
  }

  function showForm(record) {
    currentRecord = record;
    pendingUploadPath = "";
    const form = $("record-form");
    const fields = $("form-fields");
    const meta = TABLES[currentTable];
    fields.replaceChildren();
    $("form-title").textContent = record ? "Edit item" : (meta.single ? "Site details" : "Add item");
    meta.fields.forEach(([name, label, type, required, defaultValue]) => {
      const wrapper = document.createElement("div");
      wrapper.className = type === "checkbox" ? "admin-form-field admin-form-field--check" : "admin-form-field";
      const inputId = `field-${name}`;
      const input = type === "textarea" || type === "tags"
        ? document.createElement("textarea")
        : document.createElement("input");
      input.id = inputId;
      input.name = name;
      if (type === "checkbox") input.type = "checkbox";
      else if (type !== "textarea" && type !== "tags") input.type = type;
      if (required && type !== "checkbox") input.required = true;
      if (type === "number") input.step = "1";
      if (type === "tags") input.placeholder = "Example: HTML, CSS, JavaScript";
      if (type === "checkbox") input.checked = record ? Boolean(record[name]) : Boolean(defaultValue);
      else if (record && record[name] != null) {
        input.value = type === "tags" && Array.isArray(record[name]) ? record[name].join(", ") : record[name];
      } else if (defaultValue != null) input.value = defaultValue;
      const autoFilled = meta.bucket && (name === "file_path" || name === "file_type");
      if (autoFilled) {
        // Filled in from the chosen file; typing here caused invalid storage names.
        input.readOnly = true;
        input.required = false;
        input.tabIndex = -1;
      }
      const labelElement = document.createElement("label");
      labelElement.htmlFor = inputId;
      labelElement.textContent = autoFilled ? `${label} — filled in automatically` : label;
      wrapper.append(input, labelElement);
      fields.append(wrapper);
    });

    if (meta.bucket) {
      const wrapper = document.createElement("div");
      wrapper.className = "admin-form-field admin-upload-field";
      const label = document.createElement("label");
      label.htmlFor = "record-upload";
      label.textContent = "Or choose a file to upload";
      const input = document.createElement("input");
      input.id = "record-upload";
      input.type = "file";
      input.accept = currentTable === "resume_meta" ? ".pdf,application/pdf" : ".pdf,image/*";
      input.addEventListener("change", () => {
        const selectedFile = input.files && input.files[0];
        if (!selectedFile) return;
        const problem = uploadProblem(selectedFile);
        if (problem) {
          input.value = "";
          pendingUploadPath = "";
          setMessage(problem, "error");
          return;
        }
        setMessage("", "");
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        pendingUploadPath = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
        $("field-file_path").value = pendingUploadPath;
        if (currentTable === "certificates") $("field-file_type").value = fileContentType(selectedFile);
        if (currentTable === "resume_meta") {
          $("field-file_name").value = selectedFile.name;
          $("field-file_size").value = selectedFile.size;
        }
      });
      const note = document.createElement("p");
      note.className = "admin-note";
      note.textContent = `The file will be uploaded to the ${meta.bucket} folder. It is public only after you publish or activate its record.`;
      wrapper.append(label, input, note);
      fields.append(wrapper);
    }
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveRecord(event) {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    const meta = TABLES[currentTable];
    const payload = {};
    for (const [name, , type] of meta.fields) {
      const input = $("field-" + name);
      if (type === "checkbox") payload[name] = input.checked;
      else if (type === "tags") payload[name] = input.value.split(",").map((item) => item.trim()).filter(Boolean);
      else if (type === "number") payload[name] = input.value === "" ? null : Number(input.value);
      else payload[name] = input.value.trim() === "" ? null : input.value.trim();
    }
    if (meta.single) payload.id = meta.keyValue;

    let uploadedPath = "";
    const file = $("record-upload")?.files?.[0];
    if (meta.bucket && !file && !payload.file_path) {
      button.disabled = false;
      setMessage("Please choose a file to upload.", "error");
      return;
    }
    if (file) {
      const problem = uploadProblem(file);
      if (problem || !pendingUploadPath) {
        button.disabled = false;
        setMessage(problem || "Please choose the file again.", "error");
        return;
      }
      setMessage("Uploading your file…", "info");
      uploadedPath = pendingUploadPath;
      const { error: uploadError } = await client.storage.from(meta.bucket).upload(uploadedPath, file, {
        upsert: false,
        contentType: fileContentType(file)
      });
      if (uploadError) {
        button.disabled = false;
        setMessage(`File upload failed: ${uploadError.message}`, "error");
        return;
      }
      payload.file_path = uploadedPath;
      if (currentTable === "certificates") payload.file_type = fileContentType(file);
      if (currentTable === "resume_meta") {
        payload.file_name = file.name;
        payload.file_size = file.size;
      }
    }

    setMessage("Saving…", "info");
    let result;
    if (meta.single) {
      result = await client.from(currentTable).upsert(payload, { onConflict: "id" });
    } else if (currentRecord) {
      result = await client.from(currentTable).update(payload).eq("id", currentRecord.id);
    } else {
      result = await client.from(currentTable).insert(payload);
    }
    button.disabled = false;
    if (result.error) {
      if (uploadedPath) await client.storage.from(meta.bucket).remove([uploadedPath]);
      setMessage(`Could not save: ${result.error.message}`, "error");
      return;
    }
    $("record-form").hidden = true;
    currentRecord = null;
    setMessage("Saved. Drafts stay private until published.", "success");
    await loadRecords();
    await refreshTables();
  }

  async function setPublished(record) {
    const nextValue = !record.published;
    if (nextValue && !window.confirm("Publish this item on your public portfolio?")) return;
    const { error } = await client.from(currentTable).update({ published: nextValue }).eq("id", record.id);
    if (error) setMessage(`Could not update: ${error.message}`, "error");
    else {
      setMessage(nextValue ? "Published on your portfolio." : "Unpublished; hidden from visitors.", "success");
      await loadRecords();
      await refreshTables();
    }
  }

  /**
   * Safe delete, in stages, so a failure never leaves a broken item on the site:
   * 1. Items with a file are first marked cleanup_required (hidden from visitors).
   * 2. The file is removed from Supabase Storage.
   * 3. The database record is deleted.
   * If step 2 or 3 fails, the item stays hidden and shows a "Retry delete" button.
   */
  async function deleteRecord(record, isRetry) {
    const meta = TABLES[currentTable];
    const name = recordHeading(currentTable, record);

    if (currentTable === "resume_meta" && record.is_active) {
      setMessage("This is the resume visitors see. Make another resume active before deleting this one.", "error");
      return;
    }
    const question = isRetry
      ? `Try again to finish deleting "${name}"?`
      : `Delete "${name}"? This removes it from your portfolio and cannot be undone.`;
    if (!window.confirm(question)) return;

    const path = record.file_path && !/^https?:\/\//i.test(record.file_path) ? record.file_path : "";
    const hasFile = Boolean(meta.bucket && path);

    if (hasFile) {
      setMessage("Deleting… (step 1 of 3: hiding it from visitors)", "info");
      if ("cleanup_required" in record && !record.cleanup_required) {
        const { error: markError } = await client.from(currentTable)
          .update({ cleanup_required: true, ...("published" in record ? { published: false } : {}) })
          .eq("id", record.id);
        if (markError) {
          setMessage(`Could not delete: ${markError.message}`, "error");
          return;
        }
      }

      setMessage("Deleting… (step 2 of 3: removing the file)", "info");
      const { error: fileError } = await client.storage.from(meta.bucket).remove([path]);
      if (fileError) {
        setMessage(`The item is hidden, but its file could not be removed yet: ${fileError.message}. Use "Retry delete" later.`, "error");
        await loadRecords();
        await refreshTables();
        return;
      }
    }

    setMessage(hasFile ? "Deleting… (step 3 of 3: removing the record)" : "Deleting…", "info");
    const { error } = await client.from(currentTable).delete().eq("id", record.id);
    if (error) {
      setMessage(
        hasFile
          ? `The file was removed, but the record could not be deleted: ${error.message}. Use "Retry delete" later.`
          : `Could not delete: ${error.message}`,
        "error"
      );
    } else {
      setMessage(`Deleted "${name}".`, "success");
    }
    await loadRecords();
    await refreshTables();
  }

  async function activateResume(record) {
    if (!window.confirm("Make this resume the one visitors can see?")) return;
    const { error } = await client.rpc("activate_resume", { new_resume_id: record.id });
    if (error) setMessage(`Could not activate resume: ${error.message}`, "error");
    else {
      setMessage("Resume updated.", "success");
      await loadRecords();
      await refreshTables();
    }
  }

  client.auth.onAuthStateChange((event, session) => {
    if (session && session.user.id === OWNER_USER_ID) {
      showSignedIn(session);
      return;
    }
    if (session) {
      showSignedOut();
      rejectedAccount = true;
      setMessage("Only the portfolio owner can use this dashboard.", "error");
      window.setTimeout(() => client.auth.signOut(), 0);
      return;
    }
    showSignedOut();
    if (rejectedAccount) {
      rejectedAccount = false;
      setMessage("This account does not have portfolio-owner access.", "error");
    } else if (event === "SIGNED_OUT") {
      setMessage("You have signed out.", "info");
    }
  });
})();
