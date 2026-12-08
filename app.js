(() => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;

  const header = document.getElementById("siteHeader");
  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  };
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  if (!prefersReducedMotion && window.matchMedia("(pointer: fine)").matches) {
    const wash = document.querySelector(".ambient-wash");
    let washQueued = false;
    let washX = 0;
    let washY = 0;
    window.addEventListener(
      "pointermove",
      (e) => {
        washX = (e.clientX / window.innerWidth - 0.5) * 24;
        washY = (e.clientY / window.innerHeight - 0.5) * 14;
        if (washQueued || !wash) return;
        washQueued = true;
        requestAnimationFrame(() => {
          washQueued = false;
          wash.style.transform = `translate3d(${washX.toFixed(1)}px, ${washY.toFixed(1)}px, 0)`;
        });
      },
      { passive: true }
    );
  }

  // Real ring catalog ported directly from kirniy/circlebot (bot/fx.py + bot/ringfx.py)
  const RING_META = {
    ambilight: {
      name: "Свет",
      hint: "тонкая линия и мягкий свет цветами видео",
      pro: false,
    },
    hairline: {
      name: "Линия",
      hint: "тонкая чистая линия по внутреннему краю",
      pro: false,
    },
    progress: {
      name: "Прогресс",
      hint: "линия растёт вместе с полоской Telegram",
      pro: false,
    },
    lens: {
      name: "Линза",
      hint: "край как у стеклянной линзы: блик и глубина",
      pro: true,
    },
    chrome: {
      name: "Хром",
      hint: "металлический ободок с живыми отражениями",
      pro: true,
    },
    ticks: {
      name: "Шкала",
      hint: "60 делений, как безель часов, отсчитывают время",
      pro: true,
    },
    comet: {
      name: "Комета",
      hint: "тонкий след бежит по кругу",
      pro: true,
    },
    double: {
      name: "Двойная",
      hint: "две тонкие концентрические линии",
      pro: true,
    },
  };

  // Real 6 monochrome colors from bot/fx.py COLORS
  const RING_COLORS = {
    white: [250, 250, 250],
    black: [18, 18, 20],
    silver: [196, 200, 206],
    champagne: [228, 208, 166],
    red: [236, 38, 38],
    telegram: [42, 171, 238],
  };

  const gauss = (x, sigma) => Math.exp(-((x / sigma) ** 2));
  const arcBump = (g, center, width) => {
    let s = ((g - center + 0.5) % 1 + 1) % 1 - 0.5;
    return gauss(s, width);
  };

  // Live border color sampler for Ambilight (matches bot/fx.py ambilight_colors)
  const AMBI_BINS = 36;
  const samplerCanvas = document.createElement("canvas");
  samplerCanvas.width = 40;
  samplerCanvas.height = 40;
  const samplerCtx = samplerCanvas.getContext("2d", { willReadFrequently: true });

  const sampleBorderColors = (sourceEl, prevBins) => {
    const out = prevBins ? prevBins.map((c) => [...c]) : Array.from({ length: AMBI_BINS }, () => [210, 140, 180]);
    if (!samplerCtx || !sourceEl) return out;
    const ready = sourceEl.tagName === "VIDEO" ? sourceEl.readyState >= 2 : sourceEl.complete && sourceEl.naturalWidth > 0;
    if (!ready) return out;

    try {
      samplerCtx.drawImage(sourceEl, 0, 0, 40, 40);
      const data = samplerCtx.getImageData(0, 0, 40, 40).data;
      const cx = 19.5;
      const cy = 19.5;
      const rSample = 16.5;
      for (let i = 0; i < AMBI_BINS; i++) {
        const ang = (i / AMBI_BINS) * TAU - Math.PI / 2;
        const x = Math.max(0, Math.min(39, Math.round(cx + Math.cos(ang) * rSample)));
        const y = Math.max(0, Math.min(39, Math.round(cy + Math.sin(ang) * rSample)));
        const idx = (y * 40 + x) * 4;
        let r = data[idx];
        let g = data[idx + 1];
        let b = data[idx + 2];
        // Boost saturation + brightness like bot/fx.py ambilight_colors
        const grey = (r + g + b) / 3;
        r = Math.max(0, Math.min(255, grey + (r - grey) * 1.85));
        g = Math.max(0, Math.min(255, grey + (g - grey) * 1.85));
        b = Math.max(0, Math.min(255, grey + (b - grey) * 1.85));
        const peak = Math.max(r, g, b, 1);
        const boost = Math.min(2.6, Math.max(1.0, 232 / peak));
        r = Math.min(255, r * boost);
        g = Math.min(255, g * boost);
        b = Math.min(255, b * boost);
        out[i][0] = out[i][0] * 0.65 + r * 0.35;
        out[i][1] = out[i][1] * 0.65 + g * 0.35;
        out[i][2] = out[i][2] * 0.65 + b * 0.35;
      }
    } catch {
      return out;
    }
    return out;
  };

  // Exact visual renderer for all 8 bot/ringfx.py styles inside a circular canvas
  const drawBotRing = (ctx, size, style, rgb, p, ambiBins) => {
    const cx = size / 2;
    const cy = size / 2;
    const scale = size / 640; // bot/ringfx.py uses 640-space units
    const R = (320 - 7) * scale;
    const w = 2.6 * scale; // default medium thickness
    const [cr, cg, cb] = rgb;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx, 0, TAU);
    ctx.clip();

    if (style === "ambilight") {
      const bins = ambiBins || Array.from({ length: AMBI_BINS }, () => [250, 250, 250]);
      const segAngle = TAU / bins.length;
      // Soft inward screen halo
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < bins.length; i++) {
        const a0 = i * segAngle - Math.PI / 2 - 0.03;
        const a1 = (i + 1) * segAngle - Math.PI / 2 + 0.03;
        const [br, bg, bb] = bins[i];
        ctx.beginPath();
        ctx.arc(cx, cy, R - 2 * scale, a0, a1);
        ctx.strokeStyle = `rgba(${br | 0},${bg | 0},${bb | 0},0.28)`;
        ctx.lineWidth = 14 * scale;
        ctx.stroke();
      }
      ctx.restore();
      // Crisp hairline band colored by video edge
      for (let i = 0; i < bins.length; i++) {
        const a0 = i * segAngle - Math.PI / 2 - 0.02;
        const a1 = (i + 1) * segAngle - Math.PI / 2 + 0.02;
        const [br, bg, bb] = bins[i];
        ctx.beginPath();
        ctx.arc(cx, cy, R + 1 * scale, a0, a1);
        ctx.strokeStyle = `rgba(${br | 0},${bg | 0},${bb | 0},0.92)`;
        ctx.lineWidth = Math.max(1.5, w * 0.95);
        ctx.stroke();
      }
    } else if (style === "hairline") {
      ctx.save();
      ctx.shadowColor = `rgba(${cr},${cg},${cb},0.55)`;
      ctx.shadowBlur = 7 * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.92)`;
      ctx.lineWidth = Math.max(1.4, w);
      ctx.stroke();
      ctx.restore();
    } else if (style === "double") {
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.92)`;
      ctx.lineWidth = Math.max(1.4, w);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, R - 7 * scale, 0, TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.52)`;
      ctx.lineWidth = Math.max(1.1, w * 0.65);
      ctx.stroke();
    } else if (style === "progress") {
      // Faint base 20%
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.22)`;
      ctx.lineWidth = Math.max(1.4, w);
      ctx.stroke();
      // Active progress clockwise from 12 o'clock
      ctx.save();
      ctx.shadowColor = `rgba(${cr},${cg},${cb},0.65)`;
      ctx.shadowBlur = 8 * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + p * TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.96)`;
      ctx.lineWidth = Math.max(1.6, w);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    } else if (style === "comet") {
      // Faint track 12%
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.14)`;
      ctx.lineWidth = Math.max(1.3, w);
      ctx.stroke();
      // Trailing tail (0.3 turns like bot/ringfx.py)
      const tailSteps = 36;
      const tailTurns = 0.3;
      for (let s = 0; s < tailSteps; s++) {
        const f = s / tailSteps; // 0 = tail end, 1 = head
        const a0 = -Math.PI / 2 + (p - tailTurns * (1 - f)) * TAU;
        const a1 = -Math.PI / 2 + (p - tailTurns * (1 - (s + 1) / tailSteps)) * TAU;
        const alpha = Math.pow(f, 1.8) * 0.96;
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0, a1);
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.4, w * (0.7 + 0.45 * f));
        ctx.stroke();
      }
      // Bright luminous comet head
      const hx = cx + Math.cos(-Math.PI / 2 + p * TAU) * R;
      const hy = cy + Math.sin(-Math.PI / 2 + p * TAU) * R;
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 12 * scale);
      hg.addColorStop(0, `rgba(${cr},${cg},${cb},0.98)`);
      hg.addColorStop(0.45, `rgba(${cr},${cg},${cb},0.45)`);
      hg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, 12 * scale, 0, TAU);
      ctx.fill();
    } else if (style === "ticks") {
      // 60 watch bezel ticks (every 5th major longer, lit as p progresses)
      const n = 60;
      for (let i = 0; i < n; i++) {
        const pos = i / n;
        const ang = pos * TAU - Math.PI / 2;
        const major = i % 5 === 0;
        const innerR = (major ? 320 - 20 : 320 - 15) * scale;
        const outerR = (320 - 6) * scale;
        const done = pos <= p + 1e-4;
        const alpha = done ? 0.96 : 0.42;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
        ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha})`;
        ctx.lineWidth = (major ? 2.4 : 1.7) * scale;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    } else if (style === "lens") {
      // Dark glass rim vignette (last ~26px at 640)
      const vg = ctx.createRadialGradient(cx, cy, (320 - 30) * scale, cx, cy, 320 * scale);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(0.65, "rgba(0,0,0,0.22)");
      vg.addColorStop(1, "rgba(0,0,0,0.58)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, size, size);

      // Subtle outer and inner glass rim highlights (upper-left 0.86, lower-right 0.36)
      const segs = 96;
      const rOuter = (320 - 3.5) * scale;
      const rInner = (320 - 10) * scale;
      for (let i = 0; i < segs; i++) {
        const g = i / segs;
        const a0 = g * TAU - Math.PI / 2;
        const a1 = ((i + 1.2) / segs) * TAU - Math.PI / 2;
        const rimAlpha = Math.min(1, 0.16 + arcBump(g, 0.86, 0.08) + arcBump(g, 0.36, 0.055) * 0.45);
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, a0, a1);
        ctx.strokeStyle = `rgba(255,255,255,${rimAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, 1.8 * scale);
        ctx.stroke();

        const innerAlpha = Math.min(1, 0.05 + arcBump(g, 0.83, 0.055) * 0.55);
        ctx.beginPath();
        ctx.arc(cx, cy, rInner, a0, a1);
        ctx.strokeStyle = `rgba(255,255,255,${innerAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, 1.3 * scale);
        ctx.stroke();
      }
    } else if (style === "chrome") {
      // Metallic chrome rim with studio reflections moving smoothly with p
      const segs = 96;
      const rChrome = (320 - 6.5) * scale;
      const wChrome = (w + 1.1 * scale);
      const peakC = Math.max(cr, cg, cb, 1);
      const tr = cr / peakC;
      const tg = cg / peakC;
      const tb = cb / peakC;

      // Subtle dark outline edges
      ctx.beginPath();
      ctx.arc(cx, cy, rChrome, 0, TAU);
      ctx.strokeStyle = "rgba(10,12,16,0.45)";
      ctx.lineWidth = wChrome + 2.2 * scale;
      ctx.stroke();

      for (let i = 0; i < segs; i++) {
        const g = i / segs;
        const a0 = g * TAU - Math.PI / 2;
        const a1 = ((i + 1.25) / segs) * TAU - Math.PI / 2;
        let env =
          0.3 +
          0.55 * arcBump(g, (0.12 + p) % 1, 0.09) +
          0.45 * arcBump(g, (0.62 + p) % 1, 0.12) +
          0.9 * arcBump(g, (0.86 + p * 1.6) % 1, 0.03) +
          0.08 * Math.sin((g + p) * TAU * 3);
        env = Math.max(0.14, Math.min(1, env));
        const rr = Math.round(env * 255 * tr);
        const gg = Math.round(env * 255 * tg);
        const bb = Math.round(env * 255 * tb);
        ctx.beginPath();
        ctx.arc(cx, cy, rChrome, a0, a1);
        ctx.strokeStyle = `rgb(${rr},${gg},${bb})`;
        ctx.lineWidth = wChrome;
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  // Interactive Circle Workbench
  const circleShell = document.getElementById("circleShell");
  const circleViewport = document.getElementById("circleViewport");
  const previewVideo = document.getElementById("previewVideo");
  const previewImage = document.getElementById("previewImage");
  const ringCanvas = document.getElementById("ringCanvas");
  const ringCtx = ringCanvas ? ringCanvas.getContext("2d") : null;
  const circleTimer = document.getElementById("circleTimer");
  const ringCaption = document.getElementById("ringCaption");
  const ringTierHint = document.getElementById("ringTierHint");
  const zoomRange = document.getElementById("zoomRange");
  const zoomValue = document.getElementById("zoomValue");
  const fileInput = document.getElementById("fileInput");
  const uploadLabel = document.getElementById("uploadLabel");
  const dropZone = document.getElementById("dropZone");
  const stageHint = document.getElementById("stageHint");

  const VIDEO_SAMPLES = {
    duo: { mp4: "assets/sample-duo.mp4", poster: "assets/sample-duo.jpg" },
    dance: { mp4: "assets/sample-dance.mp4", poster: "assets/sample-dance.jpg" },
    crowd: { mp4: "assets/sample-crowd.mp4", poster: "assets/sample-crowd.jpg" },
  };

  let activeRing = "ambilight";
  let activeColor = "white";
  let mainAmbiBins = null;
  let lastAmbiSample = 0;

  let panX = 0;
  let panY = 0;
  let zoom = 1.06;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let startPanX = 0;
  let startPanY = 0;
  let currentObjectUrl = null;
  let fxTimeout = null;

  const applyTransform = () => {
    const maxOffset = Math.max(0, (zoom - 1) * 145);
    panX = Math.max(-maxOffset, Math.min(maxOffset, panX));
    panY = Math.max(-maxOffset, Math.min(maxOffset, panY));
    circleViewport.style.setProperty("--pan-x", `${panX.toFixed(1)}px`);
    circleViewport.style.setProperty("--pan-y", `${panY.toFixed(1)}px`);
    circleViewport.style.setProperty("--zoom", zoom.toFixed(2));
  };

  circleViewport.addEventListener("pointerdown", (e) => {
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    startPanX = panX;
    startPanY = panY;
    circleViewport.setPointerCapture(e.pointerId);
  });

  circleViewport.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    panX = startPanX + (e.clientX - dragStartX);
    panY = startPanY + (e.clientY - dragStartY);
    applyTransform();
  });

  const endDrag = () => {
    isDragging = false;
  };
  circleViewport.addEventListener("pointerup", endDrag);
  circleViewport.addEventListener("pointercancel", endDrag);

  zoomRange.addEventListener("input", () => {
    const pct = Number(zoomRange.value);
    zoom = pct / 100;
    zoomValue.textContent = `${pct}%`;
    applyTransform();
  });

  // Setup showcase demo portals (also running exact real bot/ringfx.py math!)
  const demoPortals = Array.from(document.querySelectorAll(".demo-portal")).map((el) => ({
    style: el.dataset.demoRing,
    video: el.querySelector("video"),
    canvas: el.querySelector("canvas"),
    ctx: el.querySelector("canvas")?.getContext("2d"),
    ambiBins: null,
  }));

  // Visibility gates: canvases off screen are not redrawn, and nothing runs in a hidden tab.
  const onScreen = new WeakMap();
  const isOnScreen = (el) => !el || onScreen.get(el) !== false;
  demoPortals.forEach((d) => d.canvas && onScreen.set(d.canvas, false));

  // Reading pixels back from a playing <video> is the costliest thing on the page.
  // Until the visitor first touches the page (or 7 s pass) Ambilight samples the poster instead.
  let engaged = false;
  const posterCache = new Map();
  const posterFor = (video) => {
    const src = video && video.getAttribute("poster");
    if (!src) return null;
    if (!posterCache.has(src)) {
      const im = new Image();
      im.decoding = "async";
      im.src = src;
      posterCache.set(src, im);
    }
    return posterCache.get(src);
  };
  const ambiSource = (video) => (engaged ? video : posterFor(video) || video);
  const engage = () => {
    engaged = true;
    ["pointerdown", "touchstart", "keydown", "scroll", "pointermove"].forEach((evt) =>
      window.removeEventListener(evt, engage)
    );
  };
  ["pointerdown", "touchstart", "keydown", "scroll", "pointermove"].forEach((evt) =>
    window.addEventListener(evt, engage, { passive: true })
  );
  window.addEventListener("load", () => setTimeout(engage, 7000), { once: true });
  if ("IntersectionObserver" in window) {
    const visObs = new IntersectionObserver(
      (entries) => entries.forEach((entry) => onScreen.set(entry.target, entry.isIntersecting)),
      { rootMargin: "120px 0px" }
    );
    if (ringCanvas) visObs.observe(ringCanvas);
    demoPortals.forEach((d) => d.canvas && visObs.observe(d.canvas));
  }

  let fallbackStart = performance.now() - 2800;
  const FALLBACK_LOOP = 7000;

  const renderFrame = (now) => {
    let p = 0.45;
    let seconds = 3;

    if (!previewVideo.hidden && previewVideo.duration && Number.isFinite(previewVideo.duration)) {
      const cap = Math.min(previewVideo.duration, 60);
      const cur = previewVideo.currentTime % cap;
      p = Math.max(0.02, cur / cap);
      seconds = Math.floor(cur);
    } else if (!prefersReducedMotion) {
      const elapsed = (now - fallbackStart) % FALLBACK_LOOP;
      p = elapsed / FALLBACK_LOOP;
      seconds = Math.floor(p * 7);
    }

    if (circleTimer) {
      circleTimer.textContent = `0:${String(seconds).padStart(2, "0")}`;
    }

    const mainVisible = isOnScreen(ringCanvas);
    const shouldSampleAmbi = now - lastAmbiSample > 90;
    if (shouldSampleAmbi) {
      lastAmbiSample = now;
      const srcEl = previewVideo.hidden ? previewImage : ambiSource(previewVideo);
      if (activeRing === "ambilight" && mainVisible) {
        mainAmbiBins = sampleBorderColors(srcEl, mainAmbiBins);
      }
      demoPortals.forEach((d) => {
        if (d.style === "ambilight" && d.video && isOnScreen(d.canvas)) {
          d.ambiBins = sampleBorderColors(ambiSource(d.video), d.ambiBins);
        }
      });
    }

    if (ringCtx && ringCanvas && mainVisible) {
      drawBotRing(
        ringCtx,
        ringCanvas.width,
        activeRing,
        RING_COLORS[activeColor] || RING_COLORS.white,
        p,
        mainAmbiBins
      );
    }

    demoPortals.forEach((d) => {
      if (!d.ctx || !d.canvas || !isOnScreen(d.canvas)) return;
      let dp = 0.55;
      if (d.video && d.video.duration && Number.isFinite(d.video.duration)) {
        dp = (d.video.currentTime % d.video.duration) / d.video.duration;
      } else if (!prefersReducedMotion) {
        dp = ((now - fallbackStart) % FALLBACK_LOOP) / FALLBACK_LOOP;
      }
      drawBotRing(d.ctx, d.canvas.width, d.style, RING_COLORS.white, dp, d.ambiBins);
    });

    if (!prefersReducedMotion && !document.hidden) {
      requestAnimationFrame(renderFrame);
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !prefersReducedMotion) requestAnimationFrame(renderFrame);
  });

  if (prefersReducedMotion) {
    renderFrame(performance.now());
  } else {
    requestAnimationFrame(renderFrame);
  }

  const activateInGroup = (btn, selector) => {
    const group = btn.parentElement;
    if (!group) return;
    group.querySelectorAll(selector).forEach((el) => {
      const active = el === btn;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-checked", active ? "true" : "false");
    });
  };

  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateInGroup(btn, ".seg-item");
      const sample = VIDEO_SAMPLES[btn.dataset.sample] || VIDEO_SAMPLES.duo;
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
        currentObjectUrl = null;
      }
      previewImage.hidden = true;
      previewVideo.hidden = false;
      previewVideo.poster = sample.poster;
      previewVideo.src = sample.mp4;
      previewVideo.play().catch(() => {});
      uploadLabel.textContent = "Загрузить своё видео или фото с устройства";
      stageHint.textContent = "Потяните видео внутри круга или перетащите сюда свой файл";
      panX = 0;
      panY = 0;
      applyTransform();
    });
  });

  document.querySelectorAll("[data-ring]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateInGroup(btn, ".seg-item");
      activeRing = btn.dataset.ring;
      const meta = RING_META[activeRing] || RING_META.ambilight;
      if (ringCaption) {
        ringCaption.textContent = `${meta.name} · ${meta.hint}`;
      }
      if (ringTierHint) {
        ringTierHint.textContent = "Все 8 бесплатны";
      }
      if (prefersReducedMotion) renderFrame(performance.now());
    });
  });

  document.querySelectorAll("[data-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateInGroup(btn, ".swatch");
      activeColor = btn.dataset.color;
      if (activeRing === "ambilight") {
        // Switching color naturally shows it on Линия if user was on video-colored Свет
        const hairlineBtn = document.querySelector('[data-ring="hairline"]');
        if (hairlineBtn) hairlineBtn.click();
      } else if (prefersReducedMotion) {
        renderFrame(performance.now());
      }
    });
  });

  const triggerOutro = (cls) => {
    circleShell.classList.remove("is-booming", "is-flashing");
    void circleShell.offsetWidth;
    circleShell.classList.add(cls);
    clearTimeout(fxTimeout);
    fxTimeout = setTimeout(() => {
      circleShell.classList.remove("is-booming", "is-flashing");
    }, 760);
  };

  document.querySelectorAll("[data-fx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateInGroup(btn, ".seg-item");
      const fx = btn.dataset.fx;
      circleShell.classList.toggle("is-fisheye", fx === "fisheye");
      if (fx === "fisheye" && zoom < 1.18) {
        zoom = 1.24;
        zoomRange.value = "124";
        zoomValue.textContent = "124%";
        applyTransform();
      }
      if (fx === "boom") triggerOutro("is-booming");
      if (fx === "flash") triggerOutro("is-flashing");
    });
  });

  const handleFile = (file) => {
    if (!file) return;
    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl);
    }
    currentObjectUrl = URL.createObjectURL(file);
    panX = 0;
    panY = 0;
    zoom = 1.12;
    zoomRange.value = "112";
    zoomValue.textContent = "112%";
    applyTransform();

    if (file.type.startsWith("video/")) {
      previewImage.hidden = true;
      previewVideo.hidden = false;
      previewVideo.src = currentObjectUrl;
      previewVideo.play().catch(() => {});
      uploadLabel.textContent = `Ваше видео: ${file.name.slice(0, 28)}`;
      stageHint.textContent = "Видео играет в круге. Потяните кадр, чтобы выставить центр";
    } else if (file.type.startsWith("image/")) {
      previewVideo.pause();
      previewVideo.hidden = true;
      previewImage.hidden = false;
      previewImage.src = currentObjectUrl;
      uploadLabel.textContent = `Ваше фото: ${file.name.slice(0, 28)}`;
      stageHint.textContent = "Фото в круге. Двигайте кадр и выберите живое кольцо";
    }
  };

  fileInput.addEventListener("change", (e) => {
    handleFile(e.target.files?.[0]);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.remove("is-dragover");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    handleFile(e.dataTransfer?.files?.[0]);
  });

  // Interactive Bot Simulator
  const simPhone = document.getElementById("simPhone");
  const simAvatar = document.getElementById("simAvatar");
  const simBotName = document.getElementById("simBotName");
  const simBotHandle = document.getElementById("simBotHandle");
  const simVerdict = document.getElementById("simVerdict");
  const simResponse = document.getElementById("simResponse");
  const simOptions = document.querySelectorAll(".sim-option");

  const BOTS = {
    top: {
      avatar: "Б",
      name: "Обычный бот из поиска",
      handle: "типичный бот для кружков",
      verdict: "5 подписок до старта",
      voxo: false,
      render: () => `
        <div class="sim-bot-bubble" id="simBubble">
          <p>Для продолжения подпишитесь на 5 спонсорских каналов и ботов. Лимит файла 16 МБ.</p>
          <div class="sim-wall-list">
            <div class="sim-wall-row"><span>Канал 1 · Новости и спам</span><span>Не подписан</span></div>
            <div class="sim-wall-row"><span>Канал 2 · Сливы и мемы</span><span>Не подписан</span></div>
            <div class="sim-wall-row"><span>Канал 3 · Ежедневные рассылки</span><span>Не подписан</span></div>
            <div class="sim-wall-row"><span>Канал 4 + Бот 1</span><span>Не подписан</span></div>
          </div>
          <div class="sim-inline-actions">
            <button type="button" class="sim-action-btn" data-sim-check="Вы подписаны на 0 из 5. Кружок заблокирован.">Проверить подписку</button>
            <button type="button" class="sim-rescue-btn" data-switch-voxo>Попробовать VOXO</button>
          </div>
          <div class="sim-alert" id="simAlert"></div>
        </div>
      `,
    },
    casino: {
      avatar: "С",
      name: "Бот со спонсорами",
      handle: "бот с обязательной рекламой",
      verdict: "Спонсор до старта",
      voxo: false,
      render: () => `
        <div class="sim-bot-bubble" id="simBubble">
          <p>Чтобы получить кружок бесплатно, подпишитесь на спонсора.</p>
          <div class="sim-wall-list">
            <div class="sim-wall-row"><span>Рекламный канал · Бонусы и рассылки</span><span>Обязательно</span></div>
          </div>
          <div class="sim-inline-actions">
            <button type="button" class="sim-action-btn" data-sim-check="Без подписки на спонсора бот не отдаёт кружок.">Я подписался</button>
            <button type="button" class="sim-rescue-btn" data-switch-voxo>Попробовать VOXO</button>
          </div>
          <div class="sim-alert" id="simAlert"></div>
        </div>
      `,
    },
    queue: {
      avatar: "О",
      name: "Бот с очередью",
      handle: "медленный бот с платным тарифом",
      verdict: "Завис на 0%",
      voxo: false,
      render: () => `
        <div class="sim-bot-bubble" id="simBubble">
          <p>Ваше видео добавлено в общую очередь. На бесплатном тарифе обработка может занять несколько минут.</p>
          <div class="sim-queue-bar"><div class="sim-queue-fill"></div></div>
          <div class="sim-queue-meta"><span>Статус: 0%</span><span>Впереди 42 видео</span></div>
          <div class="sim-inline-actions">
            <button type="button" class="sim-action-btn" data-sim-check="Очередь не двигается. Бот просит 250 ₽ за ускорение.">Обновить статус</button>
            <button type="button" class="sim-rescue-btn" data-switch-voxo>Сделать без очереди в VOXO</button>
          </div>
          <div class="sim-alert" id="simAlert"></div>
        </div>
      `,
    },
    voxo: {
      avatar: "V",
      name: "Кружок из видео · VOXO",
      handle: "@kruzhochki_tg_bot",
      verdict: "Готово за 2–3 сек",
      voxo: true,
      render: () => `
        <div class="sim-bot-bubble" id="simBubble">
          <div class="sim-voxo-result">
            <div class="sim-voxo-circle">
              <video src="assets/sample-dance.mp4" poster="assets/sample-dance.jpg" autoplay muted loop playsinline></video>
            </div>
            <div class="sim-voxo-copy">
              <div class="sim-voxo-done">Кружок готов за 2–3 секунды</div>
              <div class="sim-voxo-facts">Первый кружок без подписок · все 8 колец и 3D-персонажи бесплатны · видео в полном качестве</div>
              <div class="wb-bot-kb" style="margin: 6px 0 12px;">
                <span class="wb-bot-btn">↗ Как переслать</span>
                <span class="wb-bot-btn">⚙ Оформление</span>
              </div>
              <a class="btn-primary" href="https://t.me/kruzhochki_tg_bot?start=site_sim" target="_blank" rel="noopener">
                Открыть в Telegram
              </a>
            </div>
          </div>
        </div>
      `,
    },
  };

  const selectBot = (botKey) => {
    const cfg = BOTS[botKey] || BOTS.top;
    simOptions.forEach((btn) => {
      const active = btn.dataset.bot === botKey;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });

    simPhone.classList.toggle("is-voxo", cfg.voxo);
    simAvatar.textContent = cfg.avatar;
    simBotName.textContent = cfg.name;
    simBotHandle.textContent = cfg.handle;
    simVerdict.textContent = cfg.verdict;

    simResponse.innerHTML = cfg.render();
    simResponse.style.animation = "none";
    void simResponse.offsetWidth;
    simResponse.style.animation = "";

    const checkBtn = simResponse.querySelector("[data-sim-check]");
    if (checkBtn) {
      checkBtn.addEventListener("click", () => {
        const bubble = document.getElementById("simBubble");
        const alertEl = document.getElementById("simAlert");
        if (alertEl) alertEl.textContent = checkBtn.dataset.simCheck;
        if (bubble) {
          bubble.classList.remove("is-shaking");
          void bubble.offsetWidth;
          bubble.classList.add("is-shaking");
        }
      });
    }

    const rescueBtn = simResponse.querySelector("[data-switch-voxo]");
    if (rescueBtn) {
      rescueBtn.addEventListener("click", () => selectBot("voxo"));
    }
  };

  simOptions.forEach((btn) => {
    btn.addEventListener("click", () => selectBot(btn.dataset.bot));
  });
  selectBot("top");

  const hideSenderToggle = document.getElementById("hideSenderToggle");
  const forwardLabel = document.getElementById("forwardLabel");
  const forwardStatus = document.getElementById("forwardStatus");
  const forwardBotKb = document.getElementById("forwardBotKb");

  if (hideSenderToggle && forwardLabel && forwardStatus) {
    hideSenderToggle.addEventListener("change", () => {
      const hidden = hideSenderToggle.checked;
      forwardLabel.classList.toggle("is-hidden", hidden);
      if (forwardBotKb) forwardBotKb.classList.toggle("is-hidden", hidden);
      forwardStatus.textContent = hidden
        ? "Готово: без подписи и без кнопок бота"
        : "Сейчас видно имя бота и кнопки";
    });
  }

  // === Cinema3D Interactive Video Tour ===
  const cinemaVideo = document.getElementById("cinemaVideo");
  const cinemaSoundBtn = document.getElementById("cinemaSoundBtn");
  const chapterBtns = Array.from(document.querySelectorAll(".chapter-btn"));

  if (cinemaVideo && chapterBtns.length) {
    const syncChapter = () => {
      const cur = cinemaVideo.currentTime || 0;
      let activeIdx = 0;
      chapterBtns.forEach((btn, i) => {
        if (cur >= parseFloat(btn.dataset.seek || "0") - 0.15) activeIdx = i;
      });
      chapterBtns.forEach((btn, i) => btn.classList.toggle("is-active", i === activeIdx));
    };
    cinemaVideo.addEventListener("timeupdate", syncChapter);
    chapterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        cinemaVideo.currentTime = parseFloat(btn.dataset.seek || "0");
        cinemaVideo.play().catch(() => {});
        syncChapter();
      });
    });
  }

  // Lazy-play offscreen demo videos only when visible (keeps LCP & mobile battery fast)
  if ("IntersectionObserver" in window) {
    const lazyVideos = document.querySelectorAll(".demo-portal video, .tg-mini-circle video");
    const vidObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target;
          if (entry.isIntersecting) {
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      },
      { rootMargin: "160px 0px" }
    );
    lazyVideos.forEach((v) => vidObs.observe(v));
  }

  if (cinemaVideo && "IntersectionObserver" in window) {
    const cinemaObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            cinemaVideo.play().catch(() => {});
          } else {
            cinemaVideo.pause();
          }
        });
      },
      { threshold: 0.4 }
    );
    cinemaObs.observe(cinemaVideo);
  }

  if (cinemaVideo && cinemaSoundBtn) {
    cinemaSoundBtn.addEventListener("click", () => {
      cinemaVideo.muted = !cinemaVideo.muted;
      const unmuted = !cinemaVideo.muted;
      cinemaSoundBtn.setAttribute("aria-pressed", unmuted ? "true" : "false");
      cinemaSoundBtn.textContent = unmuted ? "Выключить звук" : "Включить озвучку";
      if (unmuted) cinemaVideo.play().catch(() => {});
    });
  }

  // === Interactive 3D Talking Animoji Voice Studio ===
  const animojiCanvas = document.getElementById("animojiCanvas");
  const animojiTalkBtn = document.getElementById("animojiTalkBtn");
  const animojiCaption = document.getElementById("animojiCaption");
  const voiceWaveBars = document.getElementById("voiceWaveBars");
  const charBtns = Array.from(document.querySelectorAll("[data-char]"));

  if (animojiCanvas) {
    const aCtx = animojiCanvas.getContext("2d");
    let currentChar = "fox";
    let isTalking = true;
    const CHAR_LABELS = {
      fox: "Лиса · 3D-персонаж с анимацией губ под речь",
      cat: "Кот · 3D-персонаж с анимацией губ под речь",
    };
    const VISEMES = ["REST", "AA", "EE", "OH", "OO"];
    const spriteMap = {};

    // ~120 KB per sprite: load a character only when it is about to be seen
    const loadChar = (slug) => {
      if (spriteMap[slug]) return;
      spriteMap[slug] = {};
      [...VISEMES.map((v) => `${v}_open`), "REST_closed"].forEach((name) => {
        const im = new Image();
        im.decoding = "async";
        im.src = `assets/animoji/${slug}/${name}.webp`;
        spriteMap[slug][name] = im;
      });
    };

    const barEls = [];
    if (voiceWaveBars) {
      for (let i = 0; i < 20; i++) {
        const b = document.createElement("div");
        b.className = "voice-wave-bar";
        voiceWaveBars.appendChild(b);
        barEls.push(b);
      }
    }

    charBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        currentChar = btn.dataset.char || "fox";
        loadChar(currentChar);
        charBtns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-checked", on ? "true" : "false");
        });
        if (animojiCaption) animojiCaption.textContent = CHAR_LABELS[currentChar] || "";
      });
    });

    if (animojiTalkBtn) {
      animojiTalkBtn.addEventListener("click", () => {
        isTalking = !isTalking;
        animojiTalkBtn.setAttribute("aria-pressed", isTalking ? "true" : "false");
        animojiTalkBtn.textContent = isTalking ? "❚❚" : "▶";
        animojiTalkBtn.setAttribute("aria-label", isTalking ? "Пауза" : "Воспроизвести");
      });
    }

    const drawAnimojiLoop = (nowMs) => {
      const t = nowMs / 1000;
      const size = animojiCanvas.width;
      const cx = size / 2;
      const cy = size / 2;

      aCtx.clearRect(0, 0, size, size);
      aCtx.save();
      aCtx.beginPath();
      aCtx.arc(cx, cy, cx, 0, TAU);
      aCtx.clip();

      const bg = aCtx.createRadialGradient(cx, cy * 0.86, 20, cx, cy, cx);
      bg.addColorStop(0, "#242c3b");
      bg.addColorStop(0.65, "#111621");
      bg.addColorStop(1, "#080b11");
      aCtx.fillStyle = bg;
      aCtx.fillRect(0, 0, size, size);

      const blink = (Math.floor(t * 30) % 92) < 4;
      const talkSeq = ["AA", "OH", "EE", "OO", "AA", "REST", "OH", "EE"];
      const visKey = blink ? "REST_closed" : isTalking ? `${talkSeq[Math.floor(t * 7.2) % talkSeq.length]}_open` : "REST_open";
      const sp = spriteMap[currentChar] && (spriteMap[currentChar][visKey] || spriteMap[currentChar]["REST_open"]);
      const energy = isTalking ? 0.45 + 0.45 * Math.abs(Math.sin(t * 6.8)) : 0.05;
      const bobY = Math.sin(t * 4.2) * (isTalking ? 5 : 1.5);
      const tilt = Math.sin(t * 3.1) * (isTalking ? 0.04 : 0.01);

      aCtx.save();
      aCtx.translate(cx, cy + bobY + 8);
      aCtx.rotate(tilt);
      const sc = 0.88 + energy * 0.03;
      aCtx.scale(sc, sc);
      if (sp && sp.complete && sp.naturalWidth > 0) {
        aCtx.drawImage(sp, -size / 2, -size / 2, size, size);
      }
      aCtx.restore();
      aCtx.restore();

      // Overlay real Telegram progress ring
      aCtx.save();
      aCtx.beginPath();
      aCtx.arc(cx, cy, cx - 5, 0, TAU);
      aCtx.strokeStyle = "rgba(42,171,238,0.22)";
      aCtx.lineWidth = 2.4;
      aCtx.stroke();
      const prog = isTalking ? (t * 0.14) % 1 : 0.35;
      aCtx.beginPath();
      aCtx.arc(cx, cy, cx - 5, -Math.PI / 2, -Math.PI / 2 + prog * TAU);
      aCtx.strokeStyle = "rgba(42,171,238,0.95)";
      aCtx.lineWidth = 2.6;
      aCtx.lineCap = "round";
      aCtx.stroke();
      aCtx.restore();

      barEls.forEach((el, idx) => {
        const h = isTalking ? 6 + Math.abs(Math.sin(t * 7 + idx * 0.65)) * 16 : 6 + (idx % 3) * 3;
        el.style.transform = `scaleY(${(h / 22).toFixed(3)})`;
      });

      if (animojiVisible && !prefersReducedMotion && !document.hidden) {
        requestAnimationFrame(drawAnimojiLoop);
      } else {
        animojiRunning = false;
      }
    };

    let animojiVisible = false;
    let animojiRunning = false;
    const startAnimoji = () => {
      loadChar(currentChar);
      if (animojiRunning) return;
      animojiRunning = true;
      requestAnimationFrame(drawAnimojiLoop);
    };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          animojiVisible = entries.some((entry) => entry.isIntersecting);
          if (animojiVisible) startAnimoji();
        },
        { rootMargin: "300px 0px" }
      ).observe(animojiCanvas);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && animojiVisible) startAnimoji();
      });
    } else {
      animojiVisible = true;
      startAnimoji();
    }
    // Reduced motion: one still frame once the first sprite has decoded
    if (prefersReducedMotion) {
      loadChar(currentChar);
      const still = spriteMap[currentChar] && spriteMap[currentChar].REST_open;
      if (still) still.addEventListener("load", () => requestAnimationFrame(drawAnimojiLoop), { once: true });
    }
  }

  applyTransform();
})();
