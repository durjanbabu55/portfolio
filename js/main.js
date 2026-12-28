(function () {
  const root = document.documentElement;
  const themeButton = document.querySelector(".theme-toggle");
  const navButton = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  const navLinks = [...nav.querySelectorAll("a")];

  function updateThemeLabel() {
    themeButton.textContent = root.dataset.theme === "dark" ? "Light mode" : "Dark mode";
  }

  themeButton.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("theme", root.dataset.theme);
    } catch {}
    updateThemeLabel();
  });
  updateThemeLabel();

  function setMenu(open) {
    nav.classList.toggle("open", open);
    navButton.setAttribute("aria-expanded", String(open));
  }

  navButton.addEventListener("click", () => {
    setMenu(!nav.classList.contains("open"));
  });

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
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
    const current = atBottom
      ? sections.at(-1)
      : sections.findLast((section) => section.getBoundingClientRect().top <= line);
    navLinks.forEach((link) => {
      if (current && link.hash === "#" + current.id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  document.addEventListener("scroll", updateCurrentLink, { passive: true });
  window.addEventListener("resize", updateCurrentLink);
  updateCurrentLink();

  const form = document.querySelector(".contact-form");
  const sendButton = form.querySelector("button");
  const formStatus = form.querySelector(".form-status");
  const endpoint = form.dataset.endpoint;

  if (endpoint) {
    sendButton.disabled = false;
    form.querySelector(".form-note").hidden = true;
  }

  function findErrors(message) {
    return {
      name: message.name ? "" : "Enter your name.",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)
        ? ""
        : "Enter an email address like name@example.com.",
      subject: message.subject ? "" : "Enter a subject.",
      message: message.message.length >= 10 ? "" : "Write a message of at least 10 characters.",
    };
  }

  function showStatus(text, failed = false) {
    formStatus.textContent = text;
    formStatus.classList.toggle("failed", failed);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!endpoint || sendButton.disabled) return;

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

    sendButton.disabled = true;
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
      showStatus("The message was not sent. Try again, or contact me by email or LinkedIn.", true);
    } finally {
      sendButton.disabled = false;
      sendButton.textContent = "Send message";
    }
  });

  document.querySelector("#year").textContent = new Date().getFullYear();
})();
