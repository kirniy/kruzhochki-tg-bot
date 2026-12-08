// Shared by the home page and every guide: sticky mobile CTA + scroll reveal.
(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasIO = "IntersectionObserver" in window;

  // Sticky CTA shows only while no in-page primary button is on screen
  const sticky = document.querySelector(".mobile-sticky-cta");
  // (plus any other primary button: two identical CTAs on one screen is noise)
  const heroCta = document.querySelector("[data-hero-cta]");
  const otherCtas = Array.from(document.querySelectorAll("main .btn-primary"));
  if (sticky && hasIO && heroCta) {
    const seen = new Map();
    const sync = () => {
      const anyVisible = Array.from(seen.values()).some(Boolean);
      sticky.classList.toggle("is-visible", !anyVisible);
    };
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target, e.isIntersecting));
      sync();
    });
    otherCtas.forEach((el) => obs.observe(el));
  } else if (sticky) {
    sticky.classList.add("is-visible");
  }

  // Reveal blocks that start below the fold. Anything already on screen is left alone.
  if (!hasIO || reduceMotion) return;
  const groups = [
    ".section-head",
    ".steps-grid > *",
    ".trust-strip > *",
    ".showcase-strip > *",
    ".formats-grid > *",
    ".guides-grid > *",
    ".guide-steps-ol > *",
    ".guide-tips-box",
    ".guide-prose",
    ".faq-head",
    ".faq-list",
    ".cinema-copy",
    ".cinema-player-wrap",
    ".voice-stage",
    ".voice-copy",
    ".sim-grid > *",
    ".guide-copy",
    ".guide-demo",
    ".closing-inner",
  ];
  const fold = window.innerHeight;
  const targets = [];
  document.querySelectorAll(groups.join(",")).forEach((el) => {
    if (el.getBoundingClientRect().top < fold) return;
    const idx = Array.prototype.indexOf.call(el.parentElement.children, el);
    el.style.setProperty("--i", String(Math.min(idx, 5)));
    el.setAttribute("data-reveal", "");
    targets.push(el);
  });
  if (!targets.length) return;
  root.classList.add("js-reveal");
  const revealObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        revealObs.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
  );
  targets.forEach((el) => revealObs.observe(el));
})();
