// Conditionally load the Popover API polyfill only when native support is absent.
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
}

/* ==========================================================================
   1. Two-State Dark Mode Toggle (System Default <-> Explicit Override)
   ========================================================================== */
(() => {
  const STORAGE_KEY = "color-scheme";
  const meta = document.querySelector('meta[name="color-scheme"]');
  const toggleButton = document.querySelector("[data-theme-toggle]");
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function getStoredScheme() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch {
      return null;
    }
  }

  function applyScheme(stored) {
    const scheme = stored === "light" || stored === "dark" ? stored : null;
    if (meta) {
      meta.content = scheme ?? "light dark";
    }
    if (scheme) {
      document.documentElement.dataset.theme = scheme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }

  // Ensure initial DOM state matches stored preference
  applyScheme(getStoredScheme());

  if (toggleButton) {
    toggleButton.addEventListener("click", () => {
      const stored = getStoredScheme();
      const systemScheme = darkQuery.matches ? "dark" : "light";
      const renderedScheme = stored ?? systemScheme;
      const targetScheme = renderedScheme === "dark" ? "light" : "dark";

      // If target matches current OS preference, revert to System default (clear storage).
      // Otherwise pin the literal target scheme.
      const nextStored = targetScheme === systemScheme ? null : targetScheme;

      try {
        if (nextStored) {
          localStorage.setItem(STORAGE_KEY, nextStored);
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // Still apply in-memory even if storage is blocked
      }

      applyScheme(nextStored);
    });
  }

  // Keep open tabs synchronized
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      applyScheme(getStoredScheme());
    }
  });
})();

/* ==========================================================================
   2. Responsive Navbar (Dynamic Fit Measurement + Popover Sync)
   ========================================================================== */
(() => {
  const header = document.querySelector(".site-header");
  const inner = header?.querySelector(".header-inner");
  const menu = document.getElementById("site-menu");
  const menuButton = header?.querySelector(".menu-button");

  if (!header || !inner || !menu) return;

  if (menuButton) {
    menu.addEventListener("toggle", (event) => {
      menuButton.setAttribute(
        "aria-expanded",
        event.newState === "open" ? "true" : "false"
      );
    });
  }

  let isWide = false;
  let lastHeaderWidth = 0;

  function syncNavLayout() {
    const currentWidth = header.clientWidth;

    // While collapsed, only re-measure when the header grows to avoid layout thrash.
    if (!isWide && lastHeaderWidth > 0 && currentWidth <= lastHeaderWidth) {
      return;
    }
    lastHeaderWidth = currentWidth;

    const wasOpen = !isWide && menu.matches(":popover-open");

    header.classList.add("is-measuring");
    header.classList.add("is-wide");
    menu.removeAttribute("popover");

    const fits = inner.scrollWidth <= inner.clientWidth;

    if (fits) {
      isWide = true;
    } else {
      isWide = false;
      header.classList.remove("is-wide");
      menu.setAttribute("popover", "auto");
      if (wasOpen && typeof menu.showPopover === "function") {
        try {
          menu.showPopover();
        } catch {
          // Ignore if polyfill has not finished initializing
        }
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove("is-measuring");
    });
  }

  const observer = new ResizeObserver(() => {
    syncNavLayout();
  });

  observer.observe(header);
  observer.observe(menu);

  // Close the mobile popover when an in-page section link is selected
  menu.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (link && !isWide && typeof menu.hidePopover === "function") {
      try {
        menu.hidePopover();
      } catch {
        // Already closed
      }
    }
  });

  // Initial measurement
  syncNavLayout();
})();

/* ==========================================================================
   3. Active Section Indicator (aria-current="location")
   ========================================================================== */
(() => {
  const navLinks = Array.from(document.querySelectorAll('#site-menu a[href^="#"]'));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if (!sections.length || !("IntersectionObserver" in window)) return;

  const linkById = new Map(
    navLinks.map((link) => [link.getAttribute("href").slice(1), link])
  );

  function setCurrent(id) {
    for (const [key, link] of linkById.entries()) {
      if (key === id) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length > 0) {
        setCurrent(visible[0].target.id);
      }
    },
    {
      rootMargin: "-20% 0px -65% 0px",
      threshold: 0,
    }
  );

  sections.forEach((section) => observer.observe(section));
})();

/* ==========================================================================
   4. Scroll Progress Bar Fallback (only when CSS Scroll-Driven Animations lack support)
   ========================================================================== */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || CSS.supports("animation-timeline", "scroll()")) return;

  const progress = document.getElementById("scroll-progress");
  if (!progress) return;

  function updateProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;
    progress.style.transform = `scaleX(${ratio})`;
  }

  window.addEventListener("scroll", updateProgress, { passive: true });
  window.addEventListener("resize", updateProgress, { passive: true });
  updateProgress();
})();

/* ==========================================================================
   5. Copy BibTeX Citation Buttons
   ========================================================================== */
(() => {
  const liveRegion = document.getElementById("clipboard-status");

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy-bibtex]");
    if (!button) return;

    const card = button.closest(".entry-card");
    const source = card?.querySelector(".bibtex-source");
    const bibtex = source?.textContent?.trim();
    if (!bibtex) return;

    const labelEl = button.querySelector(".copy-label");
    const originalLabel = labelEl ? labelEl.textContent : button.textContent;

    try {
      await copyText(bibtex);
      button.classList.add("is-copied");
      if (labelEl) labelEl.textContent = "Copied BibTeX!";
      if (liveRegion) liveRegion.textContent = "BibTeX citation copied to clipboard.";

      window.setTimeout(() => {
        button.classList.remove("is-copied");
        if (labelEl) labelEl.textContent = originalLabel;
        if (liveRegion) liveRegion.textContent = "";
      }, 2000);
    } catch {
      if (liveRegion) liveRegion.textContent = "Unable to copy BibTeX to clipboard.";
    }
  });
})();
