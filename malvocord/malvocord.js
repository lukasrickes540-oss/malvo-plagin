(async () => {
  "use strict";
  const KEY = "malvocord";
  const saved = (await chrome.storage.local.get(KEY))[KEY] || {};
  const save = () => chrome.storage.local.set({ [KEY]: saved });

  const style = css => {
    const el = document.createElement("style");
    el.textContent = css;
    document.head.append(el);
    return () => el.remove();
  };

  const shortcutPlugin = (value, includeBuiltins = true) => {
    const list = includeBuiltins ? { "/shrug": "¯\\_(ツ)_/¯", "/flip": "(╯°□°)╯︵ ┻━┻", "/zeit": null } : {};
    for (const line of String(value || "").split(/\r?\n/)) {
      const match = /^\s*(\/[\w-]+)\s*=\s*(.*)\s*$/.exec(line);
      if (match) list[match[1]] = match[2];
    }
    const onInput = e => {
      if (e.data !== " ") return;
      const el = e.target;
      const field = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && el.type === "text");
      const sel = getSelection();
      const before = field ? el.value.slice(0, el.selectionStart)
        : el.isContentEditable && sel.anchorNode ? sel.anchorNode.textContent.slice(0, sel.anchorOffset) : "";
      const hit = /(?:^|\s)(\/[\w-]+)\s$/.exec(before);
      if (!hit || !Object.hasOwn(list, hit[1])) return;
      const text = (list[hit[1]] ?? new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })) + " ";
      const len = hit[1].length + 1;
      if (field) el.setRangeText(text, el.selectionStart - len, el.selectionStart, "end");
      else if (sel.rangeCount) {
        const range = sel.getRangeAt(0);
        range.setStart(sel.anchorNode, Math.max(0, sel.anchorOffset - len));
        range.deleteContents(); range.insertNode(document.createTextNode(text));
        range.collapse(false); sel.removeAllRanges(); sel.addRange(range);
      }
      e.preventDefault();
    };
    document.addEventListener("input", onInput, true);
    return () => document.removeEventListener("input", onInput, true);
  };

  /* ---------- Plugins: start(wert) gibt eine Stopp-Funktion zurück ---------- */
  const plugins = [
    {
      id: "bg", name: "Eigener Hintergrund", info: "Legt ein Bild dezent über die Seite (https-Link).",
      input: "text", def: "",
      start(url) {
        if (!/^https:\/\/[^\s"'()\\]+$/.test(url)) return () => {};
        return style(`body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147483000;opacity:.12;background:url("${url}") center/cover}`);
      }
    },
    {
      id: "zoom", name: "Größere Schrift", info: "Vergrößert die Seite in Prozent (80 bis 150).",
      input: "number", def: "110",
      start(v) {
        const z = Math.min(150, Math.max(80, Number(v) || 100));
        return style(`body{zoom:${z}%}`);
      }
    },
    {
      id: "privacy", name: "Sichtschutz", info: "Verschwimmt den Chat, wenn du das Fenster verlässt.",
      start() {
        const off = style("html.mc-away body{filter:blur(12px)}");
        const away = () => document.documentElement.classList.add("mc-away");
        const back = () => document.documentElement.classList.remove("mc-away");
        addEventListener("blur", away);
        addEventListener("focus", back);
        return () => { removeEventListener("blur", away); removeEventListener("focus", back); back(); off(); };
      }
    },
    {
      id: "snips", name: "Kürzel", info: "/shrug, /flip oder /zeit tippen, dann Leertaste.",
      start: () => shortcutPlugin("")
    },
    {
      id: "customSnips", name: "Eigene Kürzel", info: "Eine Zeile pro Kürzel, zum Beispiel /hallo=Hey, wie geht's?",
      input: "textarea", def: "/brb=Bin gleich wieder da!\n/danke=Danke dir!",
      start: v => shortcutPlugin(v, false)
    },
    {
      id: "allChannels", name: "Kanäle automatisch aufklappen", info: "Öffnet erkannte eingeklappte Kanal-Kategorien und Mehr anzeigen.",
      start() {
        const clicked = new WeakSet();
        const expand = () => {
          for (const el of document.querySelectorAll('[aria-expanded="false"]')) {
            const label = `${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`.toLocaleLowerCase();
            if (/channel|channels|kanal|kanäle|category|categories|kategorie|kategorien/.test(label)) el.click();
          }
          for (const el of document.querySelectorAll("button,a,[role=button]")) {
            const label = `${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`.trim().toLocaleLowerCase();
            if (/^(show more|see all|mehr anzeigen|alle anzeigen|weitere kanäle)$/.test(label) && !clicked.has(el)) {
              clicked.add(el); el.click();
            }
          }
          for (const el of document.querySelectorAll("details:not([open])")) el.open = true;
        };
        expand();
        const observer = new MutationObserver(expand);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
      }
    },
    {
      id: "media", name: "Bilder und Videos ausblenden", info: "Blendet Medien aus; zum Lesen und bei langsamer Verbindung.",
      start: () => style("img,video,iframe{visibility:hidden!important}")
    },
    {
      id: "motion", name: "Bewegungen reduzieren", info: "Stoppt Animationen und sanfte Scroll-Effekte.",
      start: () => style("*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}")
    },
    {
      id: "contrast", name: "Mehr Kontrast", info: "Hebt Kontrast und Farbsättigung leicht an.",
      start: () => style("body{filter:contrast(1.12) saturate(1.08)}")
    },
    {
      id: "css", name: "Eigenes CSS", info: "Für eigene Designs.",
      input: "textarea", def: "",
      start: v => style(v)
    }
  ];

  const running = {};
  function apply(p) {
    running[p.id]?.();
    delete running[p.id];
    const s = saved[p.id];
    if (!s?.on) return;
    try { running[p.id] = p.start(s.value ?? p.def ?? ""); }
    catch (e) { console.error("[MalvoCord]", p.name, e); }
  }

  /* ---------- Menü (im Shadow DOM, stört die Seite nicht) ---------- */
  const host = document.createElement("div");
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font-family:"Segoe UI",system-ui,sans-serif}
    #open{position:fixed;right:16px;bottom:88px;z-index:2147483647;width:44px;height:44px;border:0;border-radius:14px;background:#7c5cff;color:#fff;font-weight:700;cursor:grab;touch-action:none;user-select:none}#open:active{cursor:grabbing}
    #panel{position:fixed;right:16px;bottom:144px;z-index:2147483647;width:min(340px,calc(100vw - 32px));max-height:min(520px,calc(100vh - 170px));overflow:auto;padding:16px;border-radius:16px;background:#17161f;color:#eeecf6;border:1px solid #322f44;animation:in .18s ease-out;resize:both;min-width:260px;min-height:180px}
    #panel[hidden]{display:none}
    #panelHeader{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:8px;border-bottom:1px solid #322f44;cursor:grab;touch-action:none;user-select:none}
    #panelHeader:active{cursor:grabbing}
    h2{margin:0;font-size:17px}
    #close{border:0;background:transparent;color:#a9a5bd;font-size:22px;line-height:1;cursor:pointer}
    #radio{margin-top:10px;padding:10px;border:1px solid #322f44;border-radius:10px;background:#111018}
    #radioTitle{font-size:13px;font-weight:700}
    #radioRow{display:flex;align-items:center;gap:8px;margin-top:8px}
    #radioPlay{padding:7px 10px;border:0;border-radius:7px;background:#7c5cff;color:#fff;cursor:pointer}
    #radioVolume{flex:1;min-width:50px;accent-color:#7c5cff}
    #radioStatus{margin-top:5px;font-size:11px;color:#a9a5bd}
    #updateStatus{min-height:16px;margin-top:8px;font-size:11px;color:#c5b8ff}
    #updateButton{margin-top:6px;padding:6px 9px;border:0;border-radius:7px;background:#7c5cff;color:#fff;cursor:pointer}
    #updateButton[hidden]{display:none}
    #search{width:100%;margin-top:10px;padding:8px;border-radius:8px;border:1px solid #322f44;background:#0f0e15;color:inherit}
    #disableAll{width:100%;margin-top:8px;padding:8px;border:1px solid #39354b;border-radius:8px;background:#242131;color:inherit;cursor:pointer}
    section{padding:12px 0;border-top:1px solid #322f44}
    label{display:flex;justify-content:space-between;gap:12px;font-weight:600;font-size:14px;cursor:pointer}
    input[type=checkbox]{width:18px;height:18px;accent-color:#7c5cff}
    p{margin:4px 0 0;font-size:12px;color:#a9a5bd}
    .value{width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid #322f44;background:#0f0e15;color:inherit}
    textarea.value{min-height:62px;resize:vertical}
    :focus-visible{outline:2px solid #b7a6ff;outline-offset:2px}
    @keyframes in{from{opacity:0;transform:translateY(8px)}}
    @media (prefers-reduced-motion:reduce){#panel{animation:none}}
  </style>
  <button id="open" title="MalvoCord (Alt+M)">MC</button>
  <div id="panel" role="dialog" aria-label="MalvoCord Einstellungen" hidden>
    <header id="panelHeader"><h2>MalvoCord</h2><button id="close" title="Schließen" aria-label="Schließen">×</button></header>
    <section id="radio" aria-label="VexoraHost Radio">
      <div id="radioTitle">VexoraHost Radio</div>
      <audio id="radioAudio" preload="none" src="https://stream.laut.fm/vexorahost"></audio>
      <div id="radioRow"><button id="radioPlay" type="button">▶ Abspielen</button><input id="radioVolume" type="range" min="0" max="1" step="0.05" aria-label="Radio-Lautstärke"></div>
      <div id="radioStatus" aria-live="polite">Bereit</div>
    </section>
    <div id="updateStatus" role="status" aria-live="polite"></div>
    <button id="updateButton" type="button" hidden>Update installieren</button>
    <input id="search" type="search" placeholder="Plugins suchen…" aria-label="Plugins suchen">
    <button id="disableAll" type="button">Alle ausschalten</button>
    <div id="pluginList"></div>
  </div>`;

  const panel = root.getElementById("panel");
  const pluginList = root.getElementById("pluginList");
  const radioAudio = root.getElementById("radioAudio");
  const radioButton = root.getElementById("radioPlay");
  const radioStatus = root.getElementById("radioStatus");
  const radioVolume = root.getElementById("radioVolume");
  radioAudio.volume = Number.isFinite(saved._radioVolume) ? saved._radioVolume : 0.7;
  radioVolume.value = String(radioAudio.volume);
  radioButton.onclick = async () => {
    if (!radioAudio.paused) { radioAudio.pause(); return; }
    radioStatus.textContent = "Verbinde…";
    try { await radioAudio.play(); }
    catch (error) { radioStatus.textContent = "Stream konnte nicht gestartet werden."; console.error("[MalvoCord] Radio", error); }
  };
  radioAudio.addEventListener("playing", () => { radioButton.textContent = "❚❚ Pause"; radioStatus.textContent = "Läuft"; });
  radioAudio.addEventListener("pause", () => { radioButton.textContent = "▶ Abspielen"; if (!radioAudio.error) radioStatus.textContent = "Pausiert"; });
  radioAudio.addEventListener("waiting", () => { radioStatus.textContent = "Puffer…"; });
  radioAudio.addEventListener("error", () => { radioStatus.textContent = "Stream nicht erreichbar."; });
  radioVolume.oninput = () => { radioAudio.volume = Number(radioVolume.value); saved._radioVolume = radioAudio.volume; save(); };
  const checks = new Map();
  for (const p of plugins) {
    const s = saved[p.id] ||= { on: false, value: p.def };
    const box = document.createElement("section");
    box.dataset.search = `${p.name} ${p.info}`.toLocaleLowerCase();
    box.innerHTML = `<label><span>${p.name}</span><input type="checkbox"></label><p>${p.info}</p>`;
    const check = box.querySelector("input");
    checks.set(p.id, check);
    check.checked = s.on;
    check.onchange = () => { s.on = check.checked; save(); apply(p); };
    if (p.input) {
      const field = document.createElement(p.input === "textarea" ? "textarea" : "input");
      if (p.input !== "textarea") field.type = p.input;
      field.className = "value";
      field.setAttribute("aria-label", p.name);
      field.value = s.value ?? "";
      field.onchange = () => { s.value = field.value; save(); apply(p); };
      box.append(field);
    }
    pluginList.append(box);
    apply(p);
  }

  root.getElementById("search").addEventListener("input", e => {
    const query = e.target.value.trim().toLocaleLowerCase();
    for (const box of pluginList.children) box.hidden = !box.dataset.search.includes(query);
  });
  root.getElementById("disableAll").onclick = () => {
    for (const p of plugins) {
      saved[p.id].on = false;
      checks.get(p.id).checked = false;
      apply(p);
    }
    save();
  };

  const toggle = () => { panel.hidden = !panel.hidden; };
  root.getElementById("close").onclick = () => { panel.hidden = true; };
  const updateStatus = root.getElementById("updateStatus");
  const updateButton = root.getElementById("updateButton");
  const onUpdateStatus = () => {
    const raw = document.documentElement.getAttribute("data-malvocord-update-status");
    if (!raw) return;
    try {
      const status = JSON.parse(raw);
      updateStatus.textContent = status.message || "";
      updateButton.hidden = !["downloading", "ready"].includes(status.state);
      updateButton.disabled = status.state !== "ready";
      updateButton.textContent = status.state === "ready" ? "Jetzt installieren" : "Update wird geladen…";
      panel.hidden = false;
    } catch (error) { console.error("[MalvoCord] Update-Status", error); }
  };
  const updateObserver = new MutationObserver(onUpdateStatus);
  updateObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-malvocord-update-status"] });
  updateButton.onclick = () => document.documentElement.setAttribute("data-malvocord-update-request", "install");

  const onUpdateCommand = e => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    const target = e.target.closest?.("textarea,input,[contenteditable],[role=textbox]");
    if (!target) return;
    const isField = target.tagName === "TEXTAREA" || target.tagName === "INPUT";
    const text = isField ? target.value : target.innerText || target.textContent || "";
    if (text.trim().toLocaleLowerCase() !== "!update") return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (isField) {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), "value")?.set;
      if (setter) setter.call(target, ""); else target.value = "";
    } else target.textContent = "";
    target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    updateStatus.textContent = "Suche nach Updates…";
    updateButton.hidden = true;
    panel.hidden = false;
    document.documentElement.setAttribute("data-malvocord-update-request", "check");
  };
  document.addEventListener("keydown", onUpdateCommand, true);

  const openButton = root.getElementById("open");
  const panelSize = () => ({
    width: panel.offsetWidth || Math.min(340, innerWidth - 32),
    height: panel.offsetHeight || Math.min(520, innerHeight - 170)
  });
  const setPanelPosition = (x, y) => {
    const size = panelSize();
    x = Math.max(0, Math.min(innerWidth - size.width, x));
    y = Math.max(0, Math.min(innerHeight - size.height, y));
    panel.style.left = `${x}px`; panel.style.top = `${y}px`;
    panel.style.right = "auto"; panel.style.bottom = "auto";
    saved._panelPosition = { x, y };
  };
  const placeButtonWithPanel = () => {
    const size = panelSize();
    const x = saved._panelPosition?.x ?? innerWidth - 16 - size.width;
    const y = saved._panelPosition?.y ?? innerHeight - 144 - size.height;
    const bx = Math.max(0, Math.min(innerWidth - 44, x + size.width - 44));
    let by = y + size.height + 12;
    if (by + 44 > innerHeight) by = y - 56;
    by = Math.max(0, Math.min(innerHeight - 44, by));
    openButton.style.left = `${bx}px`; openButton.style.top = `${by}px`;
    openButton.style.right = "auto"; openButton.style.bottom = "auto";
    saved._buttonPosition = { x: bx, y: by };
  };
  const placePanelWithButton = () => {
    const size = panelSize();
    const button = saved._buttonPosition || { x: innerWidth - 60, y: innerHeight - 88 };
    const x = button.x - size.width + 44;
    let y = button.y - size.height - 12;
    if (y < 0) y = button.y + 56;
    setPanelPosition(x, y);
  };

  const savedPanel = saved._panelPosition;
  if (savedPanel && Number.isFinite(savedPanel.x) && Number.isFinite(savedPanel.y)) {
    setPanelPosition(savedPanel.x, savedPanel.y);
    placeButtonWithPanel();
  } else if (saved._buttonPosition && Number.isFinite(saved._buttonPosition.x) && Number.isFinite(saved._buttonPosition.y)) {
    openButton.style.left = `${Math.max(0, Math.min(innerWidth - 44, saved._buttonPosition.x))}px`;
    openButton.style.top = `${Math.max(0, Math.min(innerHeight - 44, saved._buttonPosition.y))}px`;
    openButton.style.right = "auto"; openButton.style.bottom = "auto";
    placePanelWithButton();
  }
  save();

  let drag = null;
  let didDrag = false;
  openButton.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const rect = openButton.getBoundingClientRect();
    drag = { startX: e.clientX, startY: e.clientY, x: rect.left, y: rect.top };
    didDrag = false;
    openButton.setPointerCapture(e.pointerId);
  });
  openButton.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!didDrag && Math.hypot(dx, dy) < 4) return;
    didDrag = true;
    const x = Math.max(0, Math.min(innerWidth - openButton.offsetWidth, drag.x + dx));
    const y = Math.max(0, Math.min(innerHeight - openButton.offsetHeight, drag.y + dy));
    openButton.style.left = `${x}px`; openButton.style.top = `${y}px`;
    openButton.style.right = "auto"; openButton.style.bottom = "auto";
  });
  openButton.addEventListener("pointerup", () => {
    if (didDrag) {
      const rect = openButton.getBoundingClientRect();
      saved._buttonPosition = { x: rect.left, y: rect.top };
      placePanelWithButton();
      save();
    }
    drag = null;
  });
  openButton.addEventListener("click", e => {
    if (didDrag) { e.preventDefault(); e.stopImmediatePropagation(); didDrag = false; }
    else toggle();
  });

  const panelHeader = root.getElementById("panelHeader");
  let panelDrag = null;
  let panelDidDrag = false;
  panelHeader.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button")) return;
    const rect = panel.getBoundingClientRect();
    panelDrag = { startX: e.clientX, startY: e.clientY, x: rect.left, y: rect.top };
    panelDidDrag = false;
    panelHeader.setPointerCapture(e.pointerId);
  });
  panelHeader.addEventListener("pointermove", e => {
    if (!panelDrag) return;
    const dx = e.clientX - panelDrag.startX, dy = e.clientY - panelDrag.startY;
    if (!panelDidDrag && Math.hypot(dx, dy) < 4) return;
    panelDidDrag = true;
    setPanelPosition(panelDrag.x + dx, panelDrag.y + dy);
    placeButtonWithPanel();
  });
  panelHeader.addEventListener("pointerup", () => {
    if (panelDidDrag) { placeButtonWithPanel(); save(); }
    panelDrag = null;
  });
  addEventListener("resize", () => {
    if (saved._panelPosition) {
      setPanelPosition(saved._panelPosition.x, saved._panelPosition.y);
      placeButtonWithPanel();
    } else if (saved._buttonPosition) {
      saved._buttonPosition.x = Math.min(innerWidth - 44, saved._buttonPosition.x);
      saved._buttonPosition.y = Math.min(innerHeight - 44, saved._buttonPosition.y);
      openButton.style.left = `${Math.max(0, saved._buttonPosition.x)}px`;
      openButton.style.top = `${Math.max(0, saved._buttonPosition.y)}px`;
      placePanelWithButton();
    }
    save();
  });
  // Tasten im Menü nicht an die Seite weiterreichen
  panel.addEventListener("keydown", e => { if (e.key === "Escape") panel.hidden = true; e.stopPropagation(); });
  addEventListener("keydown", e => { if (e.altKey && e.code === "KeyM") { e.preventDefault(); toggle(); } });
})();
