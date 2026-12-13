import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";

import { aboutImage, posts, projects, scene, site } from "@/lib/museum/content";
import { projectFilesUrl } from "@/lib/museum/download";
import { createMuseum, type MuseumApi, type MuseumPlan } from "@/lib/museum/engine";

import { ContactForm } from "./ContactForm";

type Sheet = "menu" | "collection" | "about" | "services" | "journal" | "contact";

const PAGES: [Sheet, string][] = [
  ["collection", "Collection"],
  ["about", "About"],
  ["services", "Services"],
  ["journal", "Journal"],
  ["contact", "Contact"],
];
const SHEETS: string[] = ["menu", ...PAGES.map(([id]) => id)];
const EASE_OUT = "cubic-bezier(.22,1,.36,1)";
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function setHash(hash: string, push = false, article = false) {
  try {
    const state: Record<string, unknown> = history.state && typeof history.state === "object" ? history.state : {};
    const url = hash ? `#${hash}` : location.pathname + location.search;
    const depth = typeof state["muDepth"] === "number" ? state["muDepth"] : 0;
    if (push) history.pushState({ ...state, muDepth: depth + 1, muArticle: article }, "", url);
    else history.replaceState({ ...state, muArticle: false }, "", url);
  } catch {
    /* history can be unavailable in embedded previews */
  }
}

const Arrow = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path d="M4 10h11M10.5 5.5 15 10l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export function Museum() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<MuseumApi | null>(null);
  const arrowRef = useRef<SVGGElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const [active, setActive] = useState(-1); // -1 intro, -2 between works, >=0 near a work
  const [current, setCurrent] = useState(0);
  const [focused, setFocused] = useState(-1); // the work opened as a page
  const [plan, setPlan] = useState<MuseumPlan | null>(null);
  const [fallback, setFallback] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [article, setArticle] = useState(-1);

  const focusedRef = useRef(-1);
  focusedRef.current = focused;
  const sheetState = useRef<Sheet | null>(null);
  sheetState.current = sheet;
  const articleRef = useRef(-1);
  articleRef.current = article;
  const closing = useRef(false);
  const queued = useRef<(() => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const enterQueued = useRef(false);
  const actions = useRef<{ open?: typeof openWork; close?: typeof closeSheet; leave?: typeof leaveArticle }>({});

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), 7000);
    return () => clearTimeout(timer);
  }, []);

  const scrollTop = () => {
    if (sheetRef.current) sheetRef.current.scrollTop = 0;
  };

  function leaveArticle() {
    setArticle(-1);
    scrollTop();
    if ((history.state as { muArticle?: boolean } | null)?.muArticle) history.back();
    else setHash("journal");
  }

  function openArticle(index: number) {
    const slug = posts[index]?.slug;
    setArticle(index);
    scrollTop();
    if (slug) setHash(`journal/${slug}`, true, true);
  }

  function openSheet(name: Sheet, event?: ReactMouseEvent<HTMLElement>) {
    if (closing.current) {
      queued.current = () => openSheet(name);
      return;
    }
    if (sheetState.current === name) {
      if (name === "journal" && articleRef.current >= 0) leaveArticle();
      return;
    }
    const fresh = !sheetState.current && focusedRef.current < 0;
    if (fresh) returnFocus.current = event?.currentTarget ?? null;
    if (focusedRef.current >= 0) {
      setFocused(-1);
      void apiRef.current?.release();
    }
    setSheet(name);
    setArticle(-1);
    setHash(name, fresh);
    scrollTop();
  }

  function closeSheet(fromHistory?: boolean) {
    if ((!sheetState.current && focusedRef.current < 0) || closing.current) return;
    closing.current = true;
    if (fromHistory !== true) {
      const depth = (history.state as { muDepth?: number } | null)?.muDepth || 0;
      if (depth > 0) history.go(-depth);
      else setHash("");
    }
    const api = apiRef.current;
    api?.setInset(0);
    if (focusedRef.current >= 0) void api?.release();
    const finish = () => {
      closing.current = false;
      setSheet(null);
      setFocused(-1);
      setArticle(-1);
      const el = returnFocus.current;
      returnFocus.current = null;
      if (el?.isConnected) el.focus({ preventScroll: true });
      const next = queued.current;
      queued.current = null;
      if (next) setTimeout(next, 0);
    };
    const drawer = drawerRef.current;
    if (drawer && !reducedMotion()) {
      drawer
        .animate([{ transform: "none" }, { transform: "translateX(100%)" }], {
          duration: 620,
          easing: "cubic-bezier(.6,0,.2,1)",
          fill: "forwards",
        })
        .finished.then(finish, finish);
    } else finish();
  }

  function openWork(index: number, trigger?: HTMLElement | null, fromHash = false) {
    const work = projects[index];
    if (!work) return;
    if (closing.current) {
      queued.current = () => openWork(index, trigger, fromHash);
      return;
    }
    if (focusedRef.current < 0 && !sheetState.current) returnFocus.current = trigger ?? null;
    if (!fromHash) {
      setHash(`work/${work.slug}`, focusedRef.current < 0 && (!sheetState.current || sheetState.current === "collection"));
    }
    setSheet(null);
    setArticle(-1);
    setCurrent(index);
    setFocused(index);
    scrollTop();
    const api = apiRef.current;
    if (api) {
      const width = drawerRef.current?.offsetWidth || Math.max(innerWidth * 0.5, 480);
      const share = innerWidth <= 809 ? 0 : width / innerWidth;
      api.setInset(share > 0.9 ? 0 : share);
      void api.focus(index);
    }
  }

  function stepProject(dir: number) {
    const now = focusedRef.current;
    if (now < 0 || closing.current || !projects.length) return;
    openWork((now + dir + projects.length) % projects.length);
  }

  function goHome() {
    if (sheetState.current || focusedRef.current >= 0) closeSheet();
    else apiRef.current?.goToStart();
  }

  actions.current = { open: openWork, close: closeSheet, leave: leaveArticle };

  const open = !!sheet || focused >= 0;

  // slide the page in the first time it opens
  useIsoLayoutEffect(() => {
    if (open && !wasOpen.current) {
      const drawer = drawerRef.current;
      if (drawer && !reducedMotion()) {
        drawer.animate([{ transform: "translateX(100%)" }, { transform: "none" }], { duration: 820, easing: EASE_OUT });
      }
      sheetRef.current?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  // keep the 3D view centred in the space left of the open page
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (closing.current) return;
      const share = (drawerRef.current?.offsetWidth || 0) / (canvasRef.current?.clientWidth || 1);
      apiRef.current?.setInset(share > 0.9 ? 0 : share);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open]);

  // the address bar follows what is open, and Back closes it
  useEffect(() => {
    const sync = () => {
      const hash = location.hash.slice(1);
      if (hash && closing.current) {
        queued.current = sync;
        return;
      }
      const leaveWork = () => {
        if (focusedRef.current >= 0) {
          setFocused(-1);
          void apiRef.current?.release();
        }
      };
      if (SHEETS.includes(hash)) {
        leaveWork();
        setSheet(hash as Sheet);
        setArticle(-1);
      } else if (hash.startsWith("journal/")) {
        leaveWork();
        setSheet("journal");
        setArticle(posts.findIndex((p) => p.slug === hash.slice(8)));
      } else if (hash.startsWith("work/")) {
        const index = projects.findIndex((p) => p.slug === hash.slice(5));
        if (index >= 0 && apiRef.current) actions.current.open?.(index, null, true);
      } else if (!hash && (focusedRef.current >= 0 || sheetState.current)) {
        actions.current.close?.(true);
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  // underline under the current menu item
  useIsoLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const place = () => {
      const item = header.querySelector<HTMLElement>(".mu-nav-links [aria-current]");
      const mark = header.querySelector<HTMLElement>(".mu-nav-mark");
      if (item && mark) {
        mark.style.width = `${item.offsetWidth}px`;
        mark.style.transform = `translateX(${item.offsetLeft}px)`;
      }
    };
    place();
    window.addEventListener("resize", place);
    void document.fonts?.ready?.then(place);
    return () => window.removeEventListener("resize", place);
  }, [sheet]);

  // start the 3D museum and wire wheel, touch, pointer and keyboard to it
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const api = createMuseum(canvas, {
      projects: projects.map((p) => ({ image: p.image, title: p.title, discipline: p.discipline, year: p.year })),
      ...scene,
      rooms: site.rooms,
      closing: site.closing,
      fontFamily: getComputedStyle(stage).fontFamily,
      onReady: () => setLoaded(true),
      onActive: (index) => {
        setActive(index);
        if (index >= 0) setCurrent(index);
      },
      onMove: (progress, x, z, yaw) => {
        if (trackRef.current) trackRef.current.style.transform = `scaleX(${progress})`;
        arrowRef.current?.setAttribute(
          "transform",
          `translate(${(11 - z).toFixed(2)} ${(x + 12).toFixed(2)}) rotate(${((yaw * 180) / Math.PI).toFixed(1)})`,
        );
      },
    });
    if (!api) {
      setFallback(true);
      return;
    }
    apiRef.current = api;
    setPlan(api.plan());
    if (enterQueued.current) {
      enterQueued.current = false;
      api.goTo(0);
    }
    let hashTimer = 0;
    if (location.hash.startsWith("#work/")) {
      const index = projects.findIndex((p) => p.slug === location.hash.slice(6));
      if (index >= 0) hashTimer = window.setTimeout(() => actions.current.open?.(index, null, true), 300);
    }

    const busy = () => focusedRef.current >= 0 || !!sheetState.current;
    const STEP = 0.0145;

    // a trackpad's fading momentum is damped so the walk settles quickly
    let lastSize = 0;
    let lastTime = 0;
    let lastSign = 0;
    let falling = 0;
    let coasting = false;
    const isCoasting = (delta: number) => {
      const size = Math.abs(delta);
      const now = performance.now();
      const sign = Math.sign(delta);
      if (now - lastTime > 140 || sign !== lastSign || size > lastSize * 1.1 + 1) {
        falling = 0;
        coasting = false;
      } else if (size < lastSize && ++falling >= 6) coasting = true;
      lastSize = size;
      lastTime = now;
      lastSign = sign;
      return coasting;
    };
    const onWheel = (e: WheelEvent) => {
      if (busy()) return;
      e.preventDefault();
      api.nudge(e.deltaY * (e.deltaMode === 1 ? 16 : 1) * STEP * (isCoasting(e.deltaY) ? 0.22 : 1));
    };

    let touchY = 0;
    let touchX = 0;
    let startY = 0;
    let startX = 0;
    let moved = 0;
    let gesture = "";
    let touchTime = 0;
    let velocity = 0;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      touchY = startY = t.clientY;
      touchX = startX = t.clientX;
      moved = 0;
      gesture = "";
      velocity = 0;
      touchTime = performance.now();
      api.hold();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (busy()) return;
      e.preventDefault();
      if (e.touches.length > 1) {
        gesture = "none";
        return;
      }
      const t = e.touches[0];
      if (!t) return;
      const now = performance.now();
      moved += Math.abs(touchY - t.clientY) + Math.abs(touchX - t.clientX);
      if (!gesture && Math.hypot(t.clientX - startX, t.clientY - startY) > 7) {
        gesture = Math.abs(t.clientX - startX) > Math.abs(t.clientY - startY) * 1.25 ? "look" : "walk";
      }
      if (gesture === "walk") {
        const step = (touchY - t.clientY) * STEP * 3.4;
        api.nudge(step, false, 3.6);
        velocity = velocity * 0.65 + (step / Math.max(0.008, (now - touchTime) / 1000)) * 0.35;
      } else if (gesture === "look") {
        api.look((touchX - t.clientX) * -0.0036, 0);
      }
      touchY = t.clientY;
      touchX = t.clientX;
      touchTime = now;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return;
      const quick = performance.now() - touchTime < 90;
      if (e.type === "touchend" && gesture === "walk" && quick && Math.abs(velocity) > 1.2 && !busy()) api.fling(velocity * 0.75);
      gesture = "";
      velocity = 0;
    };

    const toView = (e: { clientX: number; clientY: number }): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      return [((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2];
    };
    let dragging = false;
    let dragged = 0;
    let dragX = 0;
    let dragY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && e.target === canvas) {
        dragging = true;
        dragged = 0;
        dragX = e.clientX;
        dragY = e.clientY;
      }
    };
    const onPointerUp = () => {
      dragging = false;
      canvas.style.cursor = "";
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || busy()) return;
      const [x, y] = toView(e);
      if (dragging) {
        dragged += Math.abs(e.clientX - dragX) + Math.abs(e.clientY - dragY);
        api.look((e.clientX - dragX) * -0.0028, (e.clientY - dragY) * 0.0016);
        dragX = e.clientX;
        dragY = e.clientY;
        if (dragged > 5) canvas.style.cursor = "grabbing";
      } else {
        api.pointer(x, y);
        canvas.style.cursor = e.target === canvas && api.pick(x, y) >= 0 ? "pointer" : "grab";
      }
    };
    const onClick = (e: MouseEvent) => {
      if (e.target !== canvas || moved > 8 || dragged > 5) {
        moved = 0;
        return;
      }
      const [x, y] = toView(e);
      const hit = api.pick(x, y);
      if (hit >= 0) actions.current.open?.(hit);
      else api.walkTo(x, y);
    };
    const onKey = (e: KeyboardEvent) => {
      if (sheetState.current && focusedRef.current < 0) {
        if (e.key === "Escape") {
          if (articleRef.current >= 0) actions.current.leave?.();
          else actions.current.close?.();
        }
        return;
      }
      if (focusedRef.current >= 0) {
        if (e.key === "Escape") actions.current.close?.();
        else if (e.key === "ArrowRight") stepProject(1);
        else if (e.key === "ArrowLeft") stepProject(-1);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const steps: Record<string, number> = { ArrowDown: -1.6, ArrowUp: 1.6, s: -1.6, w: 1.6, PageDown: 10, PageUp: -10 };
      const step = steps[key];
      if (key === "ArrowLeft") {
        e.preventDefault();
        api.stepWork(-1);
      } else if (key === "ArrowRight") {
        e.preventDefault();
        api.stepWork(1);
      } else if (key === "a") {
        e.preventDefault();
        api.look(0.14, 0);
      } else if (key === "d") {
        e.preventDefault();
        api.look(-0.14, 0);
      } else if (e.key === " " && tag !== "BUTTON" && tag !== "A") {
        e.preventDefault();
        api.nudge(e.shiftKey ? -8 : 8, true);
      } else if (e.key === "Home") {
        e.preventDefault();
        api.goToStart();
      } else if (e.key === "End") {
        e.preventDefault();
        api.goToEnd();
      } else if (step) {
        e.preventDefault();
        api.nudge(step, Math.abs(step) > 2);
      }
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("touchstart", onTouchStart, { passive: true });
    stage.addEventListener("touchmove", onTouchMove, { passive: false });
    stage.addEventListener("touchend", onTouchEnd, { passive: true });
    stage.addEventListener("touchcancel", onTouchEnd, { passive: true });
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("click", onClick);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(hashTimer);
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("touchstart", onTouchStart);
      stage.removeEventListener("touchmove", onTouchMove);
      stage.removeEventListener("touchend", onTouchEnd);
      stage.removeEventListener("touchcancel", onTouchEnd);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("click", onClick);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKey);
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = projects[current];
  const showCard = !!shown && active >= 0 && !open;
  const showIntro = active === -1 && !open;

  const header = (
    <header ref={headerRef} className={open ? "mu-top mu-raised mu-ui" : "mu-top mu-ui"}>
      <button type="button" className="mu-logo" onClick={goHome}>
        {site.brand}
      </button>
      <div className="mu-tools">
        <nav className="mu-nav" aria-label="Menu">
          <span className="mu-nav-links">
            <i className="mu-nav-mark" />
            <button type="button" className="mu-nav-a mu-ui" aria-current={sheet ? undefined : "page"} onClick={goHome}>
              Museum
            </button>
            {PAGES.map(([id, label]) => (
              <button key={id} type="button" className="mu-nav-a mu-ui" aria-current={sheet === id ? "page" : undefined} onClick={(e) => openSheet(id, e)}>
                {label}
              </button>
            ))}
          </span>
          <button type="button" className="mu-nav-a mu-menu mu-ui" aria-expanded={open} onClick={(e) => (open ? goHome() : openSheet("menu", e))}>
            {open ? "Close" : "Menu"}
          </button>
        </nav>
        <a className="mu-dl mu-ui" href={projectFilesUrl} download="museum-project.zip" aria-label="Download project files">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 3.5v9M5.5 8.5 10 13l4.5-4.5M4 16.5h12" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span>Download</span>
        </a>
      </div>
    </header>
  );

  const projectPage = (index: number): ReactNode => {
    const p = projects[index];
    if (!p) return null;
    const prev = projects[(index - 1 + projects.length) % projects.length];
    const next = projects[(index + 1) % projects.length];
    const story: [string, string][] = [
      ["The brief", p.brief],
      ["The idea", p.idea],
      ["The result", p.result],
    ];
    const facts: [string, string][] = [
      ["Client", p.client],
      ["Discipline", p.discipline],
      ["Year", p.year],
      ["Role", p.role],
      ["Materials", p.materials],
      ["Size", p.size],
      ["Made in", p.madeIn],
    ];
    return (
      <>
        <div className="mu-p-img">
          <img src={p.image} alt={p.title} decoding="async" />
        </div>
        <h2>{p.title}</h2>
        <p className="mu-lead">{p.description}</p>
        <div className="mu-p-grid">
          <div className="mu-p-story">
            {story.map(([label, text]) => (
              <section key={label}>
                <h3>{label}</h3>
                <p>{text}</p>
              </section>
            ))}
          </div>
          <dl className="mu-p-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mu-gal">
          {p.gallery.map((src, i) => (
            <div key={src}>
              <img src={src} alt={`${p.title}, view ${i + 1}`} loading="lazy" decoding="async" />
            </div>
          ))}
        </div>
        <div className="mu-p-nav">
          <button type="button" onClick={() => stepProject(-1)}>
            <small>Previous</small>
            <span>{prev?.title}</span>
          </button>
          <button type="button" onClick={() => stepProject(1)}>
            <small>Next</small>
            <span>{next?.title}</span>
          </button>
        </div>
      </>
    );
  };

  const page = (): ReactNode => {
    if (focused >= 0) return projectPage(focused);
    if (sheet === "menu") {
      return (
        <div className="mu-m">
          <button type="button" onClick={goHome}>
            Museum
          </button>
          {PAGES.map(([id, label]) => (
            <button key={id} type="button" onClick={(e) => openSheet(id, e)}>
              {label}
            </button>
          ))}
          <a href={projectFilesUrl} download="museum-project.zip">
            Download
          </a>
        </div>
      );
    }
    if (sheet === "collection") {
      return (
        <>
          <h2>{site.collection.heading}</h2>
          <p className="mu-lead">{site.collection.intro}</p>
          <ul className="mu-rows">
            {projects.map((p, i) => (
              <li key={p.slug}>
                <button type="button" onClick={() => openWork(i)}>
                  <img src={p.image} alt="" width={48} height={48} loading="lazy" decoding="async" />
                  <strong>{p.title}</strong>
                  <span>{p.discipline}</span>
                  <span>{p.year}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      );
    }
    if (sheet === "about") {
      return (
        <>
          <h2>About</h2>
          <p className="mu-big">{site.about.lead}</p>
          <div className="mu-fig">
            <img src={aboutImage} alt="A bentwood chair in a sunlit room" decoding="async" />
          </div>
          <div className="mu-text mu-text-lg">
            {site.about.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          <dl className="mu-facts">
            {site.about.facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>{site.about.stepsHeading}</h3>
          <ol className="mu-steps">
            {site.about.steps.map(([label, text]) => (
              <li key={label}>
                <strong>{label}</strong>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </>
      );
    }
    if (sheet === "services") {
      return (
        <>
          <h2>Services</h2>
          <p className="mu-lead">{site.services.lead}</p>
          <ul className="mu-offers">
            {site.services.items.map(([title, price, text]) => (
              <li key={title}>
                <div>
                  <h3>{title}</h3>
                  <span>{price}</span>
                </div>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <button type="button" className="mu-btn mu-ui" onClick={(e) => openSheet("contact", e)}>
            {site.services.cta}
          </button>
        </>
      );
    }
    if (sheet === "contact") {
      return (
        <>
          <h2>Contact</h2>
          <p className="mu-lead">{site.contact.lead}</p>
          <ContactForm />
          <dl className="mu-facts">
            {site.contact.facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mu-social">
            {site.contact.social.map(([label, href]) => (
              <a key={label} className="mu-link mu-ui" href={href} target="_blank" rel="noreferrer">
                {label}
              </a>
            ))}
          </div>
        </>
      );
    }
    if (sheet === "journal") {
      const post = article >= 0 ? posts[article] : undefined;
      if (post) {
        return (
          <>
            <button type="button" className="mu-link mu-back mu-ui" onClick={leaveArticle}>
              {site.journal.back}
            </button>
            <h2>{post.title}</h2>
            <span className="mu-date">{post.date}</span>
            <div className="mu-fig">
              <img src={post.image} alt={post.title} decoding="async" />
            </div>
            <div className="mu-text">
              {post.body.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </>
        );
      }
      return (
        <>
          <h2>{site.journal.heading}</h2>
          <p className="mu-lead">{site.journal.intro}</p>
          <ul className="mu-posts">
            {posts.map((p, i) => (
              <li key={p.slug}>
                <button type="button" onClick={() => openArticle(i)}>
                  <img src={p.image} alt="" width={96} height={96} loading="lazy" decoding="async" />
                  <span>
                    <strong>{p.title}</strong>
                    <small>{p.date}</small>
                    <i>{p.excerpt}</i>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      );
    }
    return null;
  };

  const sheetLabel = focused >= 0 ? (projects[focused]?.title ?? "Project") : (PAGES.find(([id]) => id === sheet)?.[1] ?? "Menu");

  const layer = open ? (
    <div className="mu-layer">
      <button type="button" className="mu-scrim" aria-label="Close" tabIndex={-1} onClick={() => closeSheet()} />
      <div ref={drawerRef} className="mu-drawer">
        <button type="button" className="mu-tab" aria-label="Close" onClick={() => closeSheet()}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
        <div ref={sheetRef} className="mu-sheet" role="dialog" aria-label={sheetLabel} tabIndex={-1}>
          <div className="mu-page" key={`${sheet}-${focused}-${article}`}>
            {page()}
          </div>
        </div>
      </div>
    </div>
  ) : null;

  if (fallback) {
    return (
      <section className="mu-room mu-fallback">
        {header}
        <h1>{site.heading}</h1>
        <p className="mu-lead">{site.intro}</p>
        <div className="mu-fallback-grid">
          {projects.map((p, i) => (
            <button key={p.slug} type="button" onClick={() => openWork(i)}>
              <img src={p.image} alt={p.title} loading="lazy" decoding="async" />
              <span>
                {p.title}, {p.discipline}
              </span>
            </button>
          ))}
        </div>
        {layer}
      </section>
    );
  }

  return (
    <section className="mu-room">
      <div ref={stageRef} className="mu-stage">
        <canvas ref={canvasRef} aria-hidden="true" className="mu-canvas" />
        <div className={loaded ? "mu-load mu-loaded" : "mu-load"} aria-hidden="true">
          <i />
        </div>
        {header}
        <div className={showIntro ? "mu-intro" : "mu-intro mu-off"} inert={!showIntro}>
          <h1>{site.heading}</h1>
          <p>{site.intro}</p>
          <button
            type="button"
            className="mu-btn mu-ui"
            onClick={() => {
              if (apiRef.current) apiRef.current.goTo(0);
              else enterQueued.current = true;
            }}
          >
            {site.enter}
          </button>
        </div>
        {shown && (
          <aside className={showCard ? "mu-card" : "mu-card mu-off"} inert={!showCard} aria-live="polite">
            <button key={current} type="button" className="mu-card-b mu-swap" aria-label={`View project: ${shown.title}`} onClick={(e) => openWork(current, e.currentTarget)}>
              <strong>{shown.title}</strong>
              <Arrow />
            </button>
          </aside>
        )}
        {plan && (
          <nav className="mu-plan" aria-label="Floor plan" inert={open}>
            <svg viewBox="0 0 92 24" role="presentation">
              {plan.solids.map((s, i) => (
                <rect key={i} x={11 - s[3]} y={s[0] + 12} width={s[3] - s[2]} height={s[1] - s[0]} fill="currentColor" />
              ))}
              {plan.walls.map((wall, i) => (
                <polyline key={`w${i}`} points={wall.map((p) => `${11 - p[1]},${p[0] + 12}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={0.75} />
              ))}
              {plan.circles.map((c, i) => (
                <circle key={`c${i}`} cx={11 - c[1]} cy={c[0] + 12} r={c[2]} fill="currentColor" />
              ))}
              {plan.plinths.map((c, i) => (
                <circle key={`p${i}`} cx={11 - c[1]} cy={c[0] + 12} r={c[2]} fill="currentColor" opacity={0.16} />
              ))}
              <polyline points={plan.route.map((p) => `${11 - p[1]},${p[0] + 12}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={0.22} opacity={0.42} />
              <g ref={arrowRef}>
                <path d="M1.5 0 L-1 1.1 L-.45 0 L-1 -1.1 Z" fill="currentColor" />
              </g>
            </svg>
            <div className="mu-ticks">
              {plan.works.map((w, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={projects[i]?.title}
                  aria-current={current === i && active >= 0 ? "true" : undefined}
                  style={{ left: `${((11 - w.z - w.nz * 0.5) / 92) * 100}%`, top: `${((w.x + w.nx * 0.5 + 12) / 24) * 100}%` }}
                  onClick={() => apiRef.current?.goTo(i)}
                >
                  <i />
                </button>
              ))}
            </div>
            <div className="mu-track">
              <div ref={trackRef} />
            </div>
            <div className="mu-walk">
              <button type="button" className="mu-link mu-ui" onClick={() => apiRef.current?.stepWork(-1)}>
                Previous
              </button>
              <button type="button" className="mu-link mu-ui" onClick={() => apiRef.current?.stepWork(1)}>
                Next
              </button>
            </div>
          </nav>
        )}
        {layer}
      </div>
    </section>
  );
}
