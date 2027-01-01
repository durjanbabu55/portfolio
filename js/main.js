(function () {
  const root = document.documentElement;
  const themeButton = document.querySelector(".theme-toggle");
  const navButton = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  const navLinks = [...nav.querySelectorAll("a")];
  const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");
  let themePicked = false;

  function updateThemeLabel() {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    themeButton.setAttribute("aria-label", themeButton.dataset[next]);
    const background = getComputedStyle(root).getPropertyValue("--bg").trim();
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.content = background;
    });
  }

  themeButton.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    themePicked = true;
    try {
      localStorage.setItem("theme", root.dataset.theme);
    } catch {}
    updateThemeLabel();
  });
  updateThemeLabel();

  function applyTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {}
    if (saved !== "dark" && saved !== "light") {
      if (themePicked) return;
      saved = deviceDark.matches ? "dark" : "light";
    }
    root.dataset.theme = saved;
    updateThemeLabel();
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) applyTheme();
  });
  window.addEventListener("storage", applyTheme);
  deviceDark.addEventListener("change", applyTheme);

  function setMenu(open) {
    nav.classList.toggle("open", open);
    navButton.setAttribute("aria-expanded", String(open));
  }

  navButton.addEventListener("click", () => {
    const open = !nav.classList.contains("open");
    setMenu(open);
    if (open) navLinks[0].focus();
  });

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });

  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".site-header")) setMenu(false);
  });

  document.querySelector(".site-header").addEventListener("focusout", (event) => {
    const next = event.relatedTarget;
    if (next && !event.currentTarget.contains(next)) setMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      navButton.focus();
    }
  });

  const sections = [...document.querySelectorAll("main section[id]")];

  const sectionFor = (link) => sections.find((section) => encodeURI("#" + section.id) === link.hash);
  let chosen = sectionFor(window.location);

  function updateCurrentLink() {
    const atBottom = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    const line = window.innerHeight * 0.25;
    let current = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= line) current = section;
    }
    if (atBottom) current = chosen ?? sections[sections.length - 1];
    navLinks.forEach((link) => {
      if (current && decodeURIComponent(link.hash) === "#" + current.id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  if (sections.length) {
    for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) {
      document.addEventListener(type, () => (chosen = undefined), { passive: true });
    }
    document.addEventListener("click", (event) => {
      const link = event.target.closest('a[href^="#"]');
      if (link) chosen = sectionFor(link);
      updateCurrentLink();
    });
    document.addEventListener("scroll", updateCurrentLink, { passive: true });
    window.addEventListener("resize", updateCurrentLink);
    updateCurrentLink();
  }

  document.querySelector("#year").textContent = new Date().getFullYear();

  const form = document.querySelector(".contact-form");
  if (!form) return;

  const messages = JSON.parse(form.dataset.messages);

  const copyButton = document.querySelector(".copy-button");
  if (copyButton) {
    const copyStatus = document.querySelector(".copy-status");
    const copyText = copyButton.textContent;
    copyButton.hidden = !navigator.clipboard;
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyButton.dataset.copy);
        copyButton.textContent = messages.copied;
        copyStatus.textContent = messages.copied_spoken;
      } catch {
        copyButton.textContent = messages.not_copied;
        copyStatus.textContent = messages.not_copied_spoken;
      }
      setTimeout(() => {
        copyButton.textContent = copyText;
        copyStatus.textContent = "";
      }, 2500);
    });
  }

  const sendButton = form.querySelector("button");
  const formStatus = form.querySelector(".form-status");
  const emailField = form.querySelector(".service-only");
  const { endpoint, email: ownerEmail } = form.dataset;
  const MAX_MAILTO_LENGTH = 1800;

  const sendText = sendButton.textContent;

  emailField.hidden = !endpoint;

  function findErrors(message) {
    const errors = {
      name: message.name ? "" : messages.name,
      subject: message.subject ? "" : messages.subject,
      message: message.message.length >= 10 ? "" : messages.message,
    };
    if (!endpoint) return errors;
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)
      ? ""
      : messages.email;
    return { name: errors.name, email, subject: errors.subject, message: errors.message };
  }

  function showStatus(text, result) {
    formStatus.textContent = text;
    formStatus.classList.toggle("failed", result === "failed");
    formStatus.classList.toggle("sent", result === "sent");
  }

  function copyLongMessage(text) {
    showStatus(messages.long);
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(
      () => showStatus(messages.long_copied),
      () => {}
    );
  }

  function openEmailApp(message) {
    const link = document.createElement("a");
    const body = message.message + "\r\n\r\n" + message.name;
    const start = "mailto:" + ownerEmail + "?subject=" + encodeURIComponent(message.subject);
    const full = start + "&body=" + encodeURIComponent(body);
    const tooLong = full.length > MAX_MAILTO_LENGTH;
    link.href = tooLong ? start : full;
    if (tooLong) copyLongMessage(body);
    else showStatus(messages.email_app);
    link.hidden = true;
    form.append(link);
    link.click();
    link.remove();
  }

  async function sendToService(message) {
    sendButton.setAttribute("aria-disabled", "true");
    sendButton.textContent = messages.sending;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error("Contact request failed: " + response.status);
      form.reset();
      showStatus(messages.sent, "sent");
    } catch {
      showStatus(messages.failed, "failed");
    } finally {
      sendButton.removeAttribute("aria-disabled");
      sendButton.textContent = sendText;
    }
  }

  form.addEventListener("input", (event) => {
    const { name } = event.target;
    event.target.removeAttribute("aria-invalid");
    const error = form.querySelector("#" + name + "-error");
    if (error) error.textContent = "";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (sendButton.getAttribute("aria-disabled") === "true") return;

    const message = Object.fromEntries(
      [...new FormData(form)].map(([name, value]) => [name, value.trim()])
    );
    const errors = findErrors(message);
    Object.entries(errors).forEach(([name, text]) => {
      form.elements[name].setAttribute("aria-invalid", String(Boolean(text)));
      form.querySelector("#" + name + "-error").textContent = text;
    });
    showStatus("");

    const firstInvalid = Object.keys(errors).find((name) => errors[name]);
    if (firstInvalid) {
      form.elements[firstInvalid].focus();
      return;
    }

    if (endpoint) sendToService(message);
    else openEmailApp(message);
  });
})();
