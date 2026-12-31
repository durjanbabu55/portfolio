(function () {
  const root = document.documentElement;
  const themeButton = document.querySelector(".theme-toggle");
  const navButton = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  const navLinks = [...nav.querySelectorAll("a")];

  function updateThemeLabel() {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    themeButton.setAttribute("aria-label", "Use " + next + " theme");
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.content = next === "light" ? "#10161f" : "#ffffff";
    });
  }

  themeButton.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("theme", root.dataset.theme);
    } catch {}
    updateThemeLabel();
  });
  updateThemeLabel();

  function applySavedTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {}
    if (saved !== "dark" && saved !== "light") return;
    root.dataset.theme = saved;
    updateThemeLabel();
  }

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) applySavedTheme();
  });
  window.addEventListener("storage", applySavedTheme);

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

  document.addEventListener("click", (event) => {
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

  function updateCurrentLink() {
    const atBottom = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    const line = window.innerHeight * 0.25;
    let current = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= line) current = section;
    }
    if (atBottom) current = sections[sections.length - 1];
    navLinks.forEach((link) => {
      if (current && link.hash === "#" + current.id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  if (sections.length) {
    document.addEventListener("scroll", updateCurrentLink, { passive: true });
    window.addEventListener("resize", updateCurrentLink);
    updateCurrentLink();
  }

  document.querySelector("#year").textContent = new Date().getFullYear();

  const printButton = document.querySelector(".print-button");
  if (printButton) printButton.addEventListener("click", () => window.print());

  const copyButton = document.querySelector(".copy-button");
  if (copyButton) {
    const copyStatus = document.querySelector(".copy-status");
    const copyText = copyButton.textContent;
    copyButton.hidden = !navigator.clipboard;
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyButton.dataset.copy);
        copyButton.textContent = "Copied";
        copyStatus.textContent = "Email address copied";
      } catch {
        copyButton.textContent = "Not copied";
        copyStatus.textContent = "The email address was not copied";
      }
      setTimeout(() => {
        copyButton.textContent = copyText;
        copyStatus.textContent = "";
      }, 2500);
    });
  }

  const form = document.querySelector(".contact-form");
  if (!form) return;

  const sendButton = form.querySelector("button");
  const formStatus = form.querySelector(".form-status");
  const emailField = form.querySelector(".service-only");
  const { endpoint, email: ownerEmail } = form.dataset;
  const MAX_MAILTO_LENGTH = 1800;

  const sendText = sendButton.textContent;

  emailField.hidden = !endpoint;

  function findErrors(message) {
    const errors = {
      name: message.name ? "" : "Enter your name.",
      subject: message.subject ? "" : "Enter a subject.",
      message: message.message.length >= 10 ? "" : "Write a message of at least 10 characters.",
    };
    if (!endpoint) return errors;
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)
      ? ""
      : "Enter an email address like name@example.com.";
    return { name: errors.name, email, subject: errors.subject, message: errors.message };
  }

  function showStatus(text, failed = false) {
    formStatus.textContent = text;
    formStatus.classList.toggle("failed", failed);
  }

  function copyLongMessage(text) {
    showStatus("Your message is long. Copy it from here and paste it into the email.");
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(
      () => showStatus("Your message is long, so it was copied. Paste it into the email."),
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
    else showStatus("If your email app did not open, write to " + ownerEmail + ".");
    link.hidden = true;
    form.append(link);
    link.click();
    link.remove();
  }

  async function sendToService(message) {
    sendButton.setAttribute("aria-disabled", "true");
    sendButton.textContent = "Sending…";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error("Contact request failed: " + response.status);
      form.reset();
      showStatus("Message sent. Thank you.");
    } catch {
      showStatus("The message was not sent. Try again, or write to " + ownerEmail + ".", true);
    } finally {
      sendButton.removeAttribute("aria-disabled");
      sendButton.textContent = sendText;
    }
  }

  form.addEventListener("input", (event) => {
    const { name } = event.target;
    event.target.removeAttribute("aria-invalid");
    form.querySelector("#" + name + "-error").textContent = "";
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
