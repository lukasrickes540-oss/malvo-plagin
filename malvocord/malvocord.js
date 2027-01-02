(async () => {
  "use strict";
  if (document.getElementById("malvocord-host")) return;
  const KEY = "malvocord";
  const saved = (await chrome.storage.local.get(KEY))[KEY] || {};
  if (!Array.isArray(saved._customPlugins)) saved._customPlugins = [];
  const save = () => chrome.storage.local.set({ [KEY]: saved });

  const ICON_PATHS = {
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
    text: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 4.2A10.7 10.7 0 0 1 12 4c7 0 10 8 10 8a17.6 17.6 0 0 1-3.2 4.3M6.6 6.6A17.4 17.4 0 0 0 2 12s3 8 10 8c1.6 0 3-.4 4.3-1"/>',
    mask: '<path d="M4 12h16M6 12l1.3-5.6A2 2 0 0 1 9.2 5h5.6a2 2 0 0 1 1.9 1.4L18 12M6 16a2 2 0 1 0 4 0M14 16a2 2 0 1 0 4 0M10 16h4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    slash: '<path d="M15 4 9 20"/>',
    wand: '<path d="m4 20 11-11M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 13l.7 1.3L21 15l-1.3.7L19 17l-.7-1.3L17 15l1.3-.7z"/>',
    unfold: '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
    imageOff: '<path d="M3 3l18 18M10.5 5H19a2 2 0 0 1 2 2v8.5M21 15l-4-4M3 7v10a2 2 0 0 0 2 2h12M3 17l5-5 3 3"/>',
    wind: '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h6a2.5 2.5 0 1 1-2.5 2.5"/>',
    contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
    code: '<path d="m8 6-6 6 6 6M16 6l6 6-6 6M14 4l-4 16"/>',
    puzzle: '<path d="M10 4h4v2.5a1.5 1.5 0 1 0 3 0V4h2a1 1 0 0 1 1 1v4h-2.5a1.5 1.5 0 1 0 0 3H20v4a1 1 0 0 1-1 1h-4v-2.5a1.5 1.5 0 1 0-3 0V17H8a1 1 0 0 1-1-1v-4h2.5a1.5 1.5 0 1 0 0-3H7V5a1 1 0 0 1 1-1z"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.puzzle}</svg>`;

  const style = css => {
    const el = document.createElement("style");
    el.textContent = css;
    document.head.append(el);
    return () => el.remove();
  };

  const shortcutPlugin = (value, includeBuiltins = true) => {
    const list = includeBuiltins ? { "/shrug": "┬»\\_(Ńāä)_/┬»", "/flip": "(ŌĢ»┬░Ō¢Ī┬░)ŌĢ»’ĖĄ Ōö╗ŌöüŌöŚ", "/zeit": null } : {};
    for (const line of String(value || "").split(/\r?\n/)) {
      const match = /^\s*(\/[\w-]+)\s*=\s*(.*)\s*$/.exec(line);
      if (match) list[match[1]] = match[2];
    }
    const onInput = e => {
      if (!e.data || !e.data.endsWith(" ")) return;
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
      id: "bg", icon: "image", name: "Eigener Hintergrund", info: "Legt ein Bild dezent über die Seite (https-Link).",
      input: "text", def: "",
      start(url) {
        if (!/^https:\/\/[^\s"'()\\]+$/.test(url)) return () => {};
        return style(`body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147483000;opacity:.12;background:url("${url}") center/cover}`);
      }
    },
    {
      id: "zoom", icon: "text", name: "Größere Schrift", info: "Vergrößert die Seite in Prozent (80 bis 150).",
      input: "number", def: "110",
      start(v) {
        const z = Math.min(150, Math.max(80, Number(v) || 100));
        return style(`body{zoom:${z}%}`);
      }
    },
    {
      id: "privacy", icon: "eyeOff", name: "Sichtschutz", info: "Verschwimmt den Chat, wenn du das Fenster verlässt.",
      start() {
        const off = style("html.mc-away body{filter:blur(12px)}");
        const sync = () => document.documentElement.classList.toggle("mc-away", !document.hasFocus() || document.hidden);
        addEventListener("blur", sync);
        addEventListener("focus", sync);
        document.addEventListener("visibilitychange", sync);
        sync();
        return () => {
          removeEventListener("blur", sync);
          removeEventListener("focus", sync);
          document.removeEventListener("visibilitychange", sync);
          document.documentElement.classList.remove("mc-away");
          off();
        };
      }
    },
    {
      id: "streamer", icon: "mask", name: "Streamer-Modus", info: "Verschleiert erkannte private Chats, Nachrichtentexte und Namen während des Streamens.",
      start() {
        const off = style(`
          html.mc-streamer [data-channel-type="dm"],
          html.mc-streamer [data-channel-type="private"],
          html.mc-streamer [aria-label*="direct message" i],
          html.mc-streamer [aria-label*="private" i],
          html.mc-streamer [data-message-id],
          html.mc-streamer [data-testid*="message-content" i],
          html.mc-streamer [class*="messageContent" i],
          html.mc-streamer [class*="username" i],
          html.mc-streamer [class*="displayName" i]{filter:blur(8px)!important}
        `);
        document.documentElement.classList.add("mc-streamer");
        return () => { document.documentElement.classList.remove("mc-streamer"); off(); };
      }
    },
    {
      id: "copyMessages", icon: "copy", name: "Nachrichten kopieren", info: "Zeigt beim Darüberfahren über eine Nachricht einen Kopieren-Knopf.",
      start() {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "mc-copy-message-button";
        button.textContent = "Kopieren";
        button.setAttribute("aria-label", "Nachricht in die Zwischenablage kopieren");
        const off = style(`#mc-copy-message-button{position:fixed;z-index:2147483646;padding:5px 9px;border:1px solid #55468d;border-radius:7px;background:#211b35;color:#fff;font:12px "Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px #0008}#mc-copy-message-button[hidden]{display:none}`);
        button.hidden = true;
        document.documentElement.append(button);
        let currentText = "", hideTimer;
        const findMessage = target => target instanceof Element ? (target.closest("[data-message-id]") || target.closest('[data-testid*="message-content" i]') || target.closest('[class*="messageContent" i]')) : null;
        const showFor = target => {
          const message = findMessage(target);
          if (!message) return;
          currentText = (message.innerText || message.textContent || "").trim();
          if (!currentText) return;
          clearTimeout(hideTimer);
          const rect = message.getBoundingClientRect();
          button.style.left = `${Math.max(4, Math.min(innerWidth - 92, rect.right - 88))}px`;
          button.style.top = `${Math.max(4, Math.min(innerHeight - 34, rect.top + 4))}px`;
          button.hidden = false;
          button.textContent = "Kopieren";
        };
        const onOver = event => { if (event.target !== button) showFor(event.target); else clearTimeout(hideTimer); };
        const onOut = event => {
          if (!findMessage(event.target) || event.relatedTarget === button || button.contains(event.relatedTarget)) return;
          hideTimer = setTimeout(() => { button.hidden = true; }, 180);
        };
        const onFocus = event => showFor(event.target);
        const fallbackCopy = text => {
          const field = document.createElement("textarea"); field.value = text; field.style.position = "fixed"; field.style.opacity = "0";
          document.body.append(field); field.select(); const ok = document.execCommand("copy"); field.remove(); return ok;
        };
        button.onclick = async event => {
          event.preventDefault(); event.stopPropagation();
          try {
            if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(currentText);
            else if (!fallbackCopy(currentText)) throw new Error("Kopieren nicht möglich");
            button.textContent = "Kopiert!";
          } catch {
            try { if (fallbackCopy(currentText)) button.textContent = "Kopiert!"; else button.textContent = "Fehler"; }
            catch { button.textContent = "Fehler"; }
          }
          setTimeout(() => { if (!button.hidden) button.textContent = "Kopieren"; }, 1200);
        };
        document.addEventListener("pointerover", onOver, true);
        document.addEventListener("pointerout", onOut, true);
        document.addEventListener("focusin", onFocus, true);
        return () => { document.removeEventListener("pointerover", onOver, true); document.removeEventListener("pointerout", onOut, true); document.removeEventListener("focusin", onFocus, true); button.remove(); off(); clearTimeout(hideTimer); };
      }
    },
    {
      id: "deletedLogger", icon: "trash", name: "Deleted Message Logger", info: "Merkt lokal bis zu 50 angezeigte Nachrichten, wenn sie aus dem Chat entfernt werden.",
      start() {
        const selector = '[data-message-id], [data-testid*="message-content" i], [class*="messageContent" i]';
        const pending = new Map();
        let checkTimer = null;
        const flush = () => {
          checkTimer = null;
          let changed = false;
          let existing = null;
          for (const [text, id] of pending) {
            if (id && document.querySelector(`[data-message-id="${CSS.escape(id)}"]`)) continue;
            existing ??= [...document.querySelectorAll(selector)];
            if (existing.some(el => (el.innerText || el.textContent || "").trim() === text)) continue;
            saved._deletedLogs = Array.isArray(saved._deletedLogs) ? saved._deletedLogs : [];
            if (saved._deletedLogs.some(entry => entry?.text === text && Date.now() - (entry.at || 0) < 5000)) continue;
            saved._deletedLogs.unshift({ text, at: Date.now() });
            saved._deletedLogs = saved._deletedLogs.slice(0, 50);
            changed = true;
          }
          pending.clear();
          if (changed) { save(); renderDeletedLogs(); }
        };
        const observer = new MutationObserver(records => {
          const removed = [];
          let direct = 0, nested = 0;
          for (const record of records) {
            for (const node of record.removedNodes) {
              if (!(node instanceof Element)) continue;
              if (node.matches?.(selector)) { direct++; removed.push(node); }
              const inner = node.querySelectorAll?.(selector) || [];
              if (inner.length) { nested += inner.length; removed.push(...inner); }
            }
          }
          if ((nested >= 3 && direct === 0) || direct + nested > 20) return;
          let found = false;
          for (const item of removed) {
            const text = (item.innerText || item.textContent || "").trim().slice(0, 1000);
            if (!text) continue;
            if (!pending.has(text)) pending.set(text, item.getAttribute("data-message-id") || "");
            found = true;
          }
          if (found && !checkTimer) checkTimer = setTimeout(flush, 350);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => { observer.disconnect(); clearTimeout(checkTimer); pending.clear(); };
      }
    },
    {
      id: "snips", icon: "slash", name: "Kürzel", info: "/shrug, /flip oder /zeit tippen, dann Leertaste.",
      start: () => shortcutPlugin("")
    },
    {
      id: "customSnips", icon: "wand", name: "Eigene Kürzel", info: "Eine Zeile pro Kürzel, zum Beispiel /hallo=Hey, wie geht's?",
      input: "textarea", def: "/brb=Bin gleich wieder da!\n/danke=Danke dir!",
      start: v => shortcutPlugin(v, false)
    },
    {
      id: "allChannels", icon: "unfold", name: "Kanäle automatisch aufklappen", info: "Öffnet erkannte eingeklappte Kanal-Kategorien und Mehr anzeigen.",
      start() {
        const clicked = new WeakSet();
        const inSidebar = el => !!el.closest('nav,aside,[role="navigation"],[class*="sidebar" i],[class*="channel" i],[class*="categor" i]');
        const expand = () => {
          for (const el of document.querySelectorAll('[aria-expanded="false"]')) {
            const label = `${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`.toLocaleLowerCase();
            if (/channel|channels|kanal|kanäle|category|categories|kategorie|kategorien/.test(label) && inSidebar(el)) el.click();
          }
          for (const el of document.querySelectorAll("button,a,[role=button]")) {
            const label = `${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`.trim().toLocaleLowerCase();
            if (/^(show more|see all|mehr anzeigen|alle anzeigen|weitere kanäle)$/.test(label) && !clicked.has(el) && inSidebar(el)) {
              clicked.add(el); el.click();
            }
          }
          for (const el of document.querySelectorAll("details:not([open])")) if (inSidebar(el)) el.open = true;
        };
        let frame = 0;
        const schedule = () => {
          if (frame) return;
          frame = requestAnimationFrame(() => { frame = 0; expand(); });
        };
        expand();
        const observer = new MutationObserver(schedule);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => { observer.disconnect(); cancelAnimationFrame(frame); };
      }
    },
    {
      id: "media", icon: "imageOff", name: "Bilder und Videos ausblenden", info: "Blendet Medien aus; zum Lesen und bei langsamer Verbindung.",
      start: () => style("img,video,iframe{visibility:hidden!important}")
    },
    {
      id: "motion", icon: "wind", name: "Bewegungen reduzieren", info: "Stoppt Animationen und sanfte Scroll-Effekte.",
      start: () => style("*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}")
    },
    {
      id: "contrast", icon: "contrast", name: "Mehr Kontrast", info: "Hebt Kontrast und Farbsättigung leicht an.",
      start: () => style("body{filter:contrast(1.12) saturate(1.08)}")
    },
    {
      id: "css", icon: "code", name: "Eigenes CSS", info: "Für eigene Designs.",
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

  const customRunning = new Map();
  function normalizePlugin(raw) {
    if (!raw || typeof raw !== "object") throw new Error("Ungültiges Plugin-Paket.");
    const id = String(raw.id || "").trim().toLowerCase();
    const name = String(raw.name || "").trim();
    const description = String(raw.description || "").trim();
    const version = String(raw.version || "").trim();
    const type = String(raw.type || "").trim();
    const code = String(raw.code || "");
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) throw new Error("Die Plugin-ID braucht 2 bis 40 Zeichen: a-z, 0-9 oder Bindestrich.");
    if (plugins.some(plugin => plugin.id === id)) throw new Error("Diese ID gehört schon zu einem eingebauten Plugin.");
    if (!name || name.length > 60 || description.length > 180) throw new Error("Name oder Beschreibung fehlt oder ist zu lang.");
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Version bitte im Format 1.0.0 eingeben.");
    if (!["css", "snippets"].includes(type)) throw new Error("Erlaubte Plugin-Arten sind CSS und Chat-Kürzel.");
    if (!code.trim() || code.length > 16000) throw new Error("Der Plugin-Inhalt fehlt oder ist zu lang.");
    if (type === "snippets" && !/^\s*\/[\w-]+\s*=\s*.+/m.test(code)) throw new Error("Chat-Kürzel brauchen Zeilen im Format /kuerzel=Text.");
    return { id, name, description, version, type, code };
  }
  const compareVersions = (a, b) => {
    const aa = String(a).split(".").map(Number), bb = String(b).split(".").map(Number);
    for (let i = 0; i < 3; i++) if ((aa[i] || 0) !== (bb[i] || 0)) return (aa[i] || 0) > (bb[i] || 0) ? 1 : -1;
    return 0;
  };
  function applyCustomPlugin(plugin) {
    customRunning.get(plugin.id)?.();
    customRunning.delete(plugin.id);
    if (!plugin.enabled) return;
    try {
      const stop = plugin.type === "css" ? style(plugin.code) : shortcutPlugin(plugin.code, false);
      customRunning.set(plugin.id, stop);
    } catch (error) { console.error("[MalvoCord] Custom-Plugin", plugin.id, error); }
  }

  /* ---------- Menü (im Shadow DOM, stört die Seite nicht) ---------- */
  const host = document.createElement("div");
  host.id = "malvocord-host";
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    :host{all:initial;--card:rgba(255,255,255,.038);--line:rgba(255,255,255,.07);--line-2:rgba(255,255,255,.13);--text:#f4f1ff;--muted:#aaa2c4;--dim:#7f7899;--green:#34d399;--red:#fb7185;--grad:linear-gradient(135deg,#a56bff 0%,#7c4dff 48%,#5b3df0 100%)}
    *{box-sizing:border-box;font-family:"Segoe UI Variable","Segoe UI",system-ui,-apple-system,sans-serif}
    [hidden]{display:none!important}
    button,input,select,textarea{font:inherit}
    button{cursor:pointer;transition:background-color .15s,border-color .15s,color .15s,filter .15s,transform .15s,box-shadow .15s}
    button:disabled{opacity:.5;cursor:default}
    select{color-scheme:dark}
    option{background:#141021;color:#f4f1ff}
    svg{display:block}
    :focus-visible{outline:2px solid #b7a6ff;outline-offset:2px}

    /* Schwebender MC-Knopf */
    #open{position:fixed;right:16px;bottom:88px;z-index:2147483647;width:48px;height:48px;padding:0;border:1px solid rgba(255,255,255,.15);border-radius:16px;background:#17122a;color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 0 1px rgba(167,107,255,.16),0 0 24px rgba(124,77,255,.3);cursor:grab;touch-action:none;user-select:none;overflow:visible}
    #open:hover{transform:translateY(-2px);box-shadow:0 14px 34px rgba(0,0,0,.5),0 0 30px rgba(124,77,255,.45)}
    #open:active{cursor:grabbing;transform:scale(.96)}
    #open img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;border-radius:15px}
    #open::after{content:"";position:absolute;top:-3px;right:-3px;width:13px;height:13px;border-radius:50%;background:#fbbf24;border:2px solid #0b0913;opacity:0;transform:scale(.4);transition:opacity .2s,transform .2s;box-shadow:0 0 10px rgba(251,191,36,.8);pointer-events:none}
    #open[data-update="ready"]::after{opacity:1;transform:none}
    #open[data-update="downloading"]::after{opacity:1;transform:none;background:#38bdf8;box-shadow:0 0 10px rgba(56,189,248,.8)}

    /* Panel */
    #panel{position:fixed;right:16px;bottom:144px;z-index:2147483647;display:flex;flex-direction:column;width:min(400px,calc(100vw - 24px));height:min(660px,calc(100vh - 150px));min-width:300px;min-height:320px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:hidden;padding:0;resize:both;border-radius:22px;border:1px solid rgba(255,255,255,.1);background:radial-gradient(120% 80% at 100% 0%,rgba(124,77,255,.22),transparent 55%),radial-gradient(90% 60% at 0% 100%,rgba(56,189,248,.08),transparent 60%),linear-gradient(180deg,#151122 0%,#0f0c19 100%);color:var(--text);box-shadow:0 28px 70px rgba(0,0,0,.65),0 0 0 1px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.06);animation:panelIn .2s cubic-bezier(.2,.8,.2,1)}
    #panel[hidden]{display:none}
    @keyframes panelIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
    @keyframes fadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

    /* Kopfzeile */
    #panelHeader{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 16px 12px;border:0;cursor:grab;touch-action:none;user-select:none}
    #panelHeader:active{cursor:grabbing}
    .brand{display:flex;align-items:center;gap:11px;min-width:0}
    .brandMark{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:var(--grad);box-shadow:0 6px 18px rgba(124,77,255,.45),inset 0 1px 0 rgba(255,255,255,.25);color:#fff;font-weight:800;font-size:19px;letter-spacing:-.5px}
    .brandText{display:flex;align-items:center;gap:8px;min-width:0}
    h2{margin:0;font-size:19px;font-weight:700;letter-spacing:-.2px;color:var(--text)}
    .versionPill{font-size:10px;font-weight:600;color:#cdbdff;background:rgba(139,92,246,.16);border:1px solid rgba(139,92,246,.3);padding:2px 7px;border-radius:999px;white-space:nowrap;font-variant-numeric:tabular-nums}
    #close{flex:none;display:grid;place-items:center;width:34px;height:34px;padding:0;border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.04);color:var(--muted)}
    #close:hover{background:rgba(251,113,133,.15);border-color:rgba(251,113,133,.35);color:#fecdd3}
    #close svg{width:16px;height:16px}

    /* Hauptnavigation */
    #mainTabs{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:0 14px;padding:4px;border-radius:14px;background:rgba(8,6,15,.55);border:1px solid var(--line)}
    #mainTabs button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 8px;border:0;border-radius:10px;background:transparent;color:var(--muted);font-size:13px;font-weight:600}
    #mainTabs button svg{width:15px;height:15px;flex:none}
    #mainTabs button:hover{color:#fff;background:rgba(255,255,255,.04)}
    #mainTabs button[aria-selected=true]{background:var(--grad);color:#fff;box-shadow:0 6px 16px rgba(109,75,246,.4),inset 0 1px 0 rgba(255,255,255,.2)}

    /* Inhalt */
    #body{flex:1;min-height:0;overflow:auto;padding:12px 14px 14px;scrollbar-width:thin;scrollbar-color:#423c5c transparent;overscroll-behavior:contain}
    #body::-webkit-scrollbar{width:8px}
    #body::-webkit-scrollbar-thumb{background:#3a3550;border-radius:99px;border:2px solid transparent;background-clip:padding-box}
    #body::-webkit-scrollbar-thumb:hover{background:#555074;background-clip:padding-box;border:2px solid transparent}
    .pane{animation:fadeUp .2s ease-out}

    /* Suche & Tabs */
    .searchWrap{position:relative;display:flex;align-items:center}
    .searchWrap>svg{position:absolute;left:12px;width:16px;height:16px;color:var(--dim);pointer-events:none}
    #search{width:100%;padding:10px 12px 10px 36px;border:1px solid var(--line);border-radius:12px;background:rgba(8,6,15,.55);color:var(--text);font-size:13px;outline:none;transition:border-color .18s,box-shadow .18s,background-color .18s}
    #search::placeholder{color:var(--dim)}
    #search:focus{border-color:rgba(139,92,246,.6);box-shadow:0 0 0 3px rgba(139,92,246,.15);background:rgba(8,6,15,.75)}
    #search::-webkit-search-cancel-button{filter:invert(.7)}
    #pluginTabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
    #pluginTabs button{min-height:36px;padding:6px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.025);color:var(--muted);font-size:12px;font-weight:600}
    #pluginTabs button:hover{color:#fff;border-color:var(--line-2);background:rgba(255,255,255,.05)}
    #pluginTabs button[aria-selected=true]{border-color:rgba(139,92,246,.55);background:rgba(139,92,246,.16);color:#e9e2ff;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
    #disableAll{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;margin-top:10px;min-height:38px;padding:8px 12px;border:1px solid rgba(251,113,133,.22);border-radius:11px;background:rgba(251,113,133,.07);color:#fecdd3;font-size:12.5px;font-weight:600}
    #disableAll:hover{background:rgba(251,113,133,.14);border-color:rgba(251,113,133,.4)}
    #disableAll svg{width:15px;height:15px}

    /* Plugin-Karten */
    .pluginCard,.managerCard{margin-top:10px;padding:13px 14px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));transition:border-color .18s,background-color .18s,box-shadow .18s}
    .pluginCard:hover,.managerCard:hover{border-color:var(--line-2);background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.02))}
    .pluginCard:has(input[type=checkbox]:checked),.managerCard:has(input[type=checkbox]:checked){border-color:rgba(139,92,246,.42);box-shadow:inset 0 0 0 1px rgba(139,92,246,.12),0 8px 24px -18px rgba(124,77,255,.9)}
    .pluginHead{display:flex;align-items:center;gap:10px}
    .pluginIcon,.mcIcon{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:rgba(139,92,246,.13);border:1px solid rgba(139,92,246,.2);color:#c4b5fd;transition:background .18s,color .18s,border-color .18s,box-shadow .18s}
    .pluginIcon svg,.mcIcon svg{width:17px;height:17px}
    .pluginCard:has(input:checked) .pluginIcon,.managerCard:has(input:checked) .mcIcon{background:var(--grad);border-color:transparent;color:#fff;box-shadow:0 5px 14px rgba(124,77,255,.38)}
    .pluginLabel{flex:1;display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;margin:0;font-size:14px;font-weight:650;color:var(--text);cursor:pointer}
    .pluginName{overflow-wrap:anywhere}
    p{margin:6px 0 0;font-size:12px;line-height:1.5;color:var(--muted)}
    .pluginCard>p{margin-left:44px}
    .pluginCard>.value{margin-top:10px}

    /* Schalter */
    input[type=checkbox]{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:44px;height:25px;margin:0;border-radius:999px;background:#2c2840;border:1px solid rgba(255,255,255,.08);cursor:pointer;transition:background .2s,border-color .2s,box-shadow .2s}
    input[type=checkbox]::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:#cbc5df;transition:transform .2s cubic-bezier(.3,1.4,.5,1),background .2s;box-shadow:0 1px 3px rgba(0,0,0,.4)}
    input[type=checkbox]:checked{background:var(--grad);border-color:transparent;box-shadow:0 0 16px rgba(124,77,255,.4)}
    input[type=checkbox]:checked::after{transform:translateX(19px);background:#fff}

    /* Eingabefelder */
    .value{width:100%;margin-top:10px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:rgba(8,6,15,.55);color:var(--text);font-size:12.5px;outline:none;transition:border-color .18s,box-shadow .18s}
    .value::placeholder{color:var(--dim)}
    .value:focus{border-color:rgba(139,92,246,.6);box-shadow:0 0 0 3px rgba(139,92,246,.14)}
    textarea.value{min-height:72px;resize:vertical;line-height:1.5}

    /* Store & Manager-Karten */
    .paneHead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
    .paneHeadText{min-width:0}
    .paneTitle{font-size:13.5px;font-weight:650;color:var(--text)}
    #storeStatus{margin-top:2px;font-size:11px;color:var(--dim);line-height:1.4}
    .managerHead{display:flex;align-items:center;gap:10px;min-width:0}
    .managerTitle{font-size:13.5px;font-weight:650;color:var(--text);overflow-wrap:anywhere}
    .managerMeta{margin-top:2px;font-size:11px;color:var(--dim)}
    .managerInfo{margin-top:8px;font-size:12px;line-height:1.5;color:var(--muted)}
    .managerInfo:empty{display:none}
    .managerActions{display:flex;align-items:center;gap:6px;margin-top:10px;flex-wrap:wrap}
    .managerActions label{display:flex;align-items:center;gap:7px;margin-right:auto;font-size:11.5px;font-weight:600;color:var(--muted);cursor:pointer}
    .managerActions button,.managerButton{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:6px 11px;border:1px solid var(--line-2);border-radius:9px;background:rgba(255,255,255,.045);color:#e7e2f7;font-size:11.5px;font-weight:600}
    .managerActions button:hover,.managerButton:hover:not(:disabled){background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.2)}
    .managerActions button.danger{color:#fecdd3;border-color:rgba(251,113,133,.25);background:rgba(251,113,133,.08)}
    .managerActions button.danger:hover{background:rgba(251,113,133,.16);border-color:rgba(251,113,133,.4)}
    .managerButton.primary,.managerActions button.primary{border-color:transparent;background:var(--grad);color:#fff;box-shadow:0 6px 16px rgba(109,75,246,.32)}
    .managerButton svg{width:14px;height:14px}
    .managerCard>.managerButton{width:100%;margin-top:10px}
    #storeList{margin-top:2px}

    /* Entwicklerbereich */
    .devHint{display:flex;gap:8px;align-items:flex-start;margin-top:10px;padding:10px 12px;border:1px solid rgba(56,189,248,.18);border-radius:12px;background:rgba(56,189,248,.06);color:#bfe8ff;font-size:11.5px;line-height:1.5}
    .devHint svg{width:15px;height:15px;flex:none;margin-top:1px;color:#7dd3fc}
    .fieldLabel{display:block;margin-top:11px;font-size:11px;font-weight:600;color:var(--muted);letter-spacing:.2px}
    #developerPane input,#developerPane select,#developerPane textarea{width:100%;margin-top:6px;padding:9px 11px;border:1px solid var(--line);border-radius:10px;background:rgba(8,6,15,.55);color:var(--text);font-size:12.5px;outline:none;transition:border-color .18s,box-shadow .18s}
    #developerPane input:focus,#developerPane select:focus,#developerPane textarea:focus{border-color:rgba(139,92,246,.6);box-shadow:0 0 0 3px rgba(139,92,246,.14)}
    #developerPane input::placeholder,#developerPane textarea::placeholder{color:var(--dim)}
    #developerPane textarea{min-height:120px;resize:vertical;font-family:"Cascadia Code",Consolas,monospace;font-size:12px;line-height:1.5}
    .fieldRow{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .devActions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .devActions .managerButton{flex:1}
    #devStatus{margin-top:10px;font-size:11.5px;line-height:1.45;color:#c4b5fd}
    #devStatus:empty{display:none}

    /* Werkzeuge & Aussehen */
    .pane .widget{margin-top:10px;padding:14px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015))}
    .pane .widget:first-child{margin-top:0}
    .widgetTitle{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:650;color:var(--text)}
    .widgetHead{display:flex;align-items:center;gap:9px;min-width:0}
    .widgetIcon{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:rgba(139,92,246,.13);border:1px solid rgba(139,92,246,.2);color:#c4b5fd}
    .widgetIcon svg{width:15px;height:15px}
    .widget>p{margin-top:8px}
    #notesSaved{font-size:10px;font-weight:600;color:var(--green);background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.2);padding:2px 7px;border-radius:999px;white-space:nowrap}
    #notesSaved:empty{display:none}
    #notesInput{width:100%;min-height:96px;max-height:200px;margin-top:10px;padding:10px 12px;resize:vertical;border:1px solid var(--line);border-radius:11px;background:rgba(8,6,15,.55);color:var(--text);font-size:12.5px;line-height:1.55;outline:none;transition:border-color .18s,box-shadow .18s}
    #notesInput::placeholder{color:var(--dim)}
    #notesInput:focus{border-color:rgba(139,92,246,.6);box-shadow:0 0 0 3px rgba(139,92,246,.14)}

    /* Weltuhr */
    #zoneControls{display:flex;gap:7px;margin-top:10px}
    #zoneSelect{flex:1;min-width:0;padding:9px 11px;border:1px solid var(--line);border-radius:10px;background:rgba(8,6,15,.55);color:var(--text);font-size:12.5px;outline:none;transition:border-color .18s}
    #zoneSelect:focus{border-color:rgba(139,92,246,.6)}
    #addZone{display:inline-flex;align-items:center;gap:6px;padding:0 13px;border:0;border-radius:10px;background:var(--grad);color:#fff;font-size:12px;font-weight:650;box-shadow:0 6px 14px rgba(109,75,246,.3);white-space:nowrap}
    #addZone:hover{filter:brightness(1.08)}
    #clockList{margin-top:8px}
    .clockRow{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line)}
    .clockRow:first-child{border-top:0}
    .clockName{flex:1;min-width:0;font-size:12px;font-weight:600;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .clockTime{font-variant-numeric:tabular-nums;font-size:12.5px;font-weight:650;color:#e9e4fb;white-space:nowrap}
    .removeZone{flex:none;display:grid;place-items:center;width:24px;height:24px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dim);font-size:16px;line-height:1}
    .removeZone:hover{background:rgba(251,113,133,.14);color:#fda4af}
    .clockEmpty{margin-top:8px;font-size:11.5px;color:var(--dim)}

    /* Gelöschte Nachrichten */
    #deletedLogs{max-height:170px;overflow:auto;margin-top:8px;font-size:11.5px;scrollbar-width:thin}
    .deletedLog{padding:7px 0;border-top:1px solid var(--line);overflow-wrap:anywhere;line-height:1.45;color:#ded9ee}
    .deletedLog:first-child{border-top:0}
    .deletedLog>span:first-child{display:block;margin-bottom:2px;font-size:10.5px;color:var(--dim)}
    #clearDeletedLogs{margin-top:8px;padding:6px 10px;border:1px solid var(--line-2);border-radius:8px;background:rgba(255,255,255,.035);color:var(--muted);font-size:11px;font-weight:600}
    #clearDeletedLogs:hover{color:#fecdd3;border-color:rgba(251,113,133,.35);background:rgba(251,113,133,.08)}

    /* Übersetzer */
    #translateControls{display:flex;align-items:center;gap:6px;margin-top:10px}
    #translateControls select{flex:1;min-width:0;padding:9px 8px;border:1px solid var(--line);border-radius:10px;background:rgba(8,6,15,.55);color:var(--text);font-size:12px;outline:none}
    #translateControls select:focus{border-color:rgba(139,92,246,.6)}
    #swapLang{flex:none;display:grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid var(--line);border-radius:9px;background:rgba(255,255,255,.04);color:var(--muted);font-size:15px;line-height:1}
    #swapLang:hover{color:#fff;border-color:rgba(139,92,246,.5);background:rgba(139,92,246,.15)}
    #translateButton{display:inline-flex;align-items:center;justify-content:center;gap:7px;width:100%;margin-top:9px;min-height:38px;padding:8px 12px;border:0;border-radius:11px;background:var(--grad);color:#fff;font-size:12.5px;font-weight:650;box-shadow:0 8px 18px rgba(109,75,246,.3)}
    #translateButton:hover{filter:brightness(1.08)}
    #translateButton svg{width:15px;height:15px}
    #translateStatus{margin-top:8px;font-size:11.5px;color:var(--muted);line-height:1.45}
    #translateStatus:empty{display:none}
    .translateResult{margin-top:8px;padding:10px 12px;border:1px solid rgba(56,189,248,.2);border-radius:11px;background:rgba(56,189,248,.07);color:#d7f1ff;font-size:12.5px;line-height:1.5;overflow-wrap:anywhere}
    .translateResult:empty{display:none}

    /* Logo */
    .logoRow{display:flex;align-items:flex-start;gap:12px;margin-top:12px}
    #logoPreview{flex:none;width:52px;height:52px;border-radius:15px;object-fit:cover;background:#1c1630;border:1px solid var(--line-2);box-shadow:0 8px 20px rgba(0,0,0,.35)}
    .logoFields{flex:1;min-width:0}
    #logoFile{display:block;width:100%;font-size:11px;color:var(--muted)}
    #logoFile::file-selector-button{margin-right:8px;padding:7px 10px;border:1px solid var(--line-2);border-radius:8px;background:rgba(255,255,255,.055);color:#e9e4fb;font-size:11.5px;font-weight:600;cursor:pointer;transition:background-color .15s,border-color .15s}
    #logoFile::file-selector-button:hover{background:rgba(255,255,255,.1)}
    #resetLogo{margin-top:9px;padding:6px 10px;border:1px solid var(--line-2);border-radius:8px;background:rgba(255,255,255,.035);color:var(--muted);font-size:11px;font-weight:600}
    #resetLogo:hover{color:#fff;border-color:rgba(255,255,255,.2);background:rgba(255,255,255,.07)}
    #logoStatus{margin-top:7px;font-size:11px;color:var(--muted);line-height:1.4}
    #logoStatus:empty{display:none}

    /* Fußzeile */
    #footer{flex:none;padding:12px 14px 14px;border-top:1px solid var(--line);background:linear-gradient(180deg,rgba(20,16,34,.7),rgba(12,10,20,.92))}
    #updateStatus{font-size:11.5px;color:#c9bcff;line-height:1.45}
    #updateStatus:empty{display:none}
    #updateStatus:not(:empty){margin-bottom:8px}
    #updateButton{display:inline-flex;align-items:center;justify-content:center;width:100%;margin-bottom:8px;min-height:36px;padding:8px 12px;border:0;border-radius:10px;background:var(--grad);color:#fff;font-size:12px;font-weight:650;box-shadow:0 6px 16px rgba(109,75,246,.35)}
    #updateButton:hover:not(:disabled){filter:brightness(1.08)}
    #radio{display:flex;flex-direction:column;gap:10px;margin:0;padding:0;border:0;background:none}
    .radioTop{display:flex;align-items:center;gap:10px}
    .radioBadge{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,rgba(139,92,246,.28),rgba(56,189,248,.18));border:1px solid rgba(139,92,246,.3);color:#d6c9ff;transition:background .2s,color .2s,box-shadow .2s}
    .radioBadge>svg{width:18px;height:18px}
    #radio.playing .radioBadge{background:var(--grad);color:#fff;box-shadow:0 0 20px rgba(124,77,255,.5)}
    .eq{display:none;align-items:center;gap:2px;height:16px}
    .eq i{display:block;width:3px;height:100%;border-radius:2px;background:#fff;transform-origin:center;animation:eq .9s ease-in-out infinite}
    .eq i:nth-child(2){animation-delay:-.25s}
    .eq i:nth-child(3){animation-delay:-.5s}
    .eq i:nth-child(4){animation-delay:-.12s}
    @keyframes eq{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
    #radio.playing .radioBadge>svg{display:none}
    #radio.playing .eq{display:flex}
    .radioMeta{flex:1;min-width:0}
    #radioTitle{font-size:12.5px;font-weight:650;color:var(--text);line-height:1.25}
    #radioStatus{margin-top:1px;font-size:10.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .radioRow{display:flex;align-items:center;gap:9px}
    #radioPlay{flex:none;display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:6px 12px;border:0;border-radius:10px;background:var(--grad);color:#fff;font-size:11.5px;font-weight:650;white-space:nowrap;box-shadow:0 6px 14px rgba(109,75,246,.3)}
    #radioPlay:hover{filter:brightness(1.08)}
    .volIcon{flex:none;width:15px;height:15px;color:var(--dim)}
    #radioVolume{-webkit-appearance:none;appearance:none;flex:1;min-width:50px;height:4px;border-radius:99px;background:linear-gradient(90deg,#8b5cf6 var(--vol,70%),#2d2940 var(--vol,70%));outline:none;cursor:pointer}
    #radioVolume::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#fff;border:2px solid #8b5cf6;box-shadow:0 2px 6px rgba(0,0,0,.4);cursor:pointer}
    #radioVolPct{flex:none;width:32px;text-align:right;font-size:10.5px;color:var(--dim);font-variant-numeric:tabular-nums}

    @media (max-width:360px){
      #body{padding:10px 10px 12px}
      #panelHeader{padding:14px 12px 10px}
      #mainTabs{margin:0 10px}
      #footer{padding:10px 12px 12px}
      .fieldRow{grid-template-columns:1fr}
    }
    @media (prefers-reduced-motion:reduce){
      #panel,.pane{animation:none}
      .eq i{animation:none}
      *{transition:none!important}
    }

    /* 文A Translate Button */
    #mc-translate-btn{position:fixed;z-index:2147483646;display:none;align-items:center;justify-content:center;width:28px;height:28px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:#1a1626;color:#d4c9ff;font:600 15px "Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)}
    #mc-translate-btn:hover{background:#2a2240;border-color:rgba(139,92,246,.6);color:#fff}
    #mc-translate-tip{position:fixed;z-index:2147483647;display:none;padding:5px 9px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#181320;color:#e9e4fb;font:12px "Segoe UI",system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.55);pointer-events:none;white-space:nowrap}
    #mc-translate-panel{position:fixed;z-index:2147483647;display:none;width:min(320px,calc(100vw - 24px));padding:12px;border:1px solid rgba(255,255,255,.12);border-radius:14px;background:linear-gradient(180deg,#171226,#0f0c19);color:#f4f1ff;font:12.5px "Segoe UI",system-ui,sans-serif;box-shadow:0 18px 48px rgba(0,0,0,.65)}
    #mc-translate-panel .mc-row{display:flex;gap:6px;align-items:center}
    #mc-translate-panel select{flex:1;min-width:0;padding:7px 8px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(8,6,15,.6);color:#f4f1ff;font-size:12px;outline:none}
    #mc-translate-panel select:focus{border-color:rgba(139,92,246,.6)}
    #mc-translate-panel .mc-go{flex:none;padding:7px 12px;border:0;border-radius:8px;background:linear-gradient(135deg,#a56bff,#5b3df0);color:#fff;font-size:12px;font-weight:650;cursor:pointer}
    #mc-translate-panel .mc-go:hover{filter:brightness(1.08)}
    #mc-translate-panel .mc-close{flex:none;width:26px;height:26px;border:1px solid rgba(255,255,255,.1);border-radius:7px;background:rgba(255,255,255,.04);color:#aaa2c4;cursor:pointer;line-height:1}
    #mc-translate-panel .mc-close:hover{color:#fff}
    #mc-translate-panel .mc-src{margin-top:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.07);border-radius:8px;background:rgba(8,6,15,.5);color:#aaa2c4;font-size:11.5px;line-height:1.45;max-height:80px;overflow:auto}
    #mc-translate-panel .mc-out{margin-top:6px;padding:8px 10px;border:1px solid rgba(56,189,248,.22);border-radius:8px;background:rgba(56,189,248,.07);color:#d7f1ff;font-size:12.5px;line-height:1.5;min-height:18px;overflow-wrap:anywhere}
    #mc-translate-panel .mc-status{margin-top:6px;font-size:11px;color:#aaa2c4}
  </style>
  <button id="open" title="MalvoCord (Alt+M)" aria-label="MalvoCord öffnen"><img id="openLogo" alt="MalvoCord"></button>
  <div id="panel" role="dialog" aria-label="MalvoCord Einstellungen" hidden>
    <header id="panelHeader">
      <div class="brand">
        <span class="brandMark" aria-hidden="true">M</span>
        <div class="brandText"><h2>MalvoCord</h2><span id="versionPill" class="versionPill"></span></div>
      </div>
      <button id="close" title="Schließen" aria-label="Schließen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </header>
    <nav id="mainTabs" role="tablist">
      <button type="button" data-pane="plugins" aria-selected="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/></svg><span>Plugins</span></button>
      <button type="button" data-pane="tools" aria-selected="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h7M15 18h5"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="13" cy="18" r="2"/></svg><span>Werkzeuge</span></button>
      <button type="button" data-pane="look" aria-selected="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H13a2 2 0 0 1 0-4h3.5A4.5 4.5 0 0 0 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/></svg><span>Aussehen</span></button>
    </nav>
    <div id="body">
    <div class="pane" data-name="plugins">
    <div class="searchWrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg><input id="search" type="search" placeholder="Plugins suchen…" aria-label="Plugins suchen"></div>
    <div id="pluginTabs" role="tablist">
      <button type="button" data-tab="installed" aria-selected="true">Installiert</button>
      <button type="button" data-tab="store" aria-selected="false">Store</button>
      <button type="button" data-tab="developer" aria-selected="false">Entwickeln</button>
    </div>
    <button id="disableAll" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v9M6.3 6.8a8 8 0 1 0 11.4 0"/></svg>Alle ausschalten</button>
    <div id="pluginList"></div>
    <div id="storePane" hidden>
      <div class="paneHead">
        <div class="paneHeadText"><div class="paneTitle">Plugin-Store</div><div id="storeStatus" role="status" aria-live="polite">Store noch nicht geladen.</div></div>
        <button id="refreshStore" class="managerButton" type="button" title="Store aktualisieren"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/></svg>Aktualisieren</button>
      </div>
      <div id="storeList"></div>
    </div>
    <div id="developerPane" hidden>
      <div class="devHint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>Plugins bestehen aus CSS oder Chat-Kürzeln. JavaScript-Code wird nicht ausgeführt.</span></div>
      <label class="fieldLabel">ID<input id="devId" placeholder="ID, z. B. mein-plugin" aria-label="Plugin-ID"></label>
      <label class="fieldLabel">Name<input id="devName" placeholder="Pluginname" aria-label="Pluginname"></label>
      <label class="fieldLabel">Beschreibung<input id="devDescription" placeholder="Beschreibung" aria-label="Beschreibung"></label>
      <div class="fieldRow">
        <label class="fieldLabel">Version<input id="devVersion" value="1.0.0" placeholder="Version" aria-label="Version"></label>
        <label class="fieldLabel">Art<select id="devType" aria-label="Plugin-Art"><option value="css">CSS</option><option value="snippets">Chat-Kürzel</option></select></label>
      </div>
      <label class="fieldLabel">Inhalt<textarea id="devCode" placeholder="CSS-Regeln oder /kuerzel=Text" aria-label="Plugin-Inhalt"></textarea></label>
      <div class="devActions">
        <button id="createPlugin" class="managerButton primary" type="button">Plugin installieren</button>
        <button id="importPlugin" class="managerButton" type="button">Paket importieren</button>
      </div>
      <div id="devStatus" role="status" aria-live="polite"></div>
      <input id="importFile" type="file" accept=".json,application/json" hidden>
    </div>
    </div>
    <div class="pane" data-name="tools" hidden>
    <section id="notesPanel" class="widget">
      <div class="widgetTitle"><span class="widgetHead"><span class="widgetIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14a1 1 0 0 1 1 1v11l-5 5H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M15 20v-5h5M8 8h8M8 12h5"/></svg></span>Mini-Notizblock</span><span id="notesSaved"></span></div>
      <textarea id="notesInput" maxlength="4000" placeholder="Notiz für dich…"></textarea>
    </section>
    <section id="worldClock" class="widget">
      <div class="widgetTitle"><span class="widgetHead"><span class="widgetIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></span>Uhr für deine Community</span></div>
      <div id="zoneControls">
        <select id="zoneSelect" aria-label="Zeitzone hinzufügen"></select>
        <button id="addZone" type="button">Hinzufügen</button>
      </div>
      <div id="clockList"></div>
    </section>
    <section id="deletedLogPanel" class="widget"><div class="widgetTitle"><span class="widgetHead"><span class="widgetIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg></span>Gelöschte Nachrichten</span></div><p>Nur lokal gespeichert, maximal 50 Einträge.</p><div id="deletedLogs"></div><button id="clearDeletedLogs" type="button">Verlauf löschen</button></section>
    <section id="translator" class="widget"><div class="widgetTitle"><span class="widgetHead"><span class="widgetIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h9M8.5 5c0 4-2 7-5 8M6 9c1 2 3 4 6 5M14 19l4-10 4 10M15.5 16h5"/></svg></span>MALVO Übersetzer</span></div><p>Markiere Chattext und übersetze ihn auf Knopfdruck. Der markierte Text wird an MyMemory gesendet.</p><div id="translateControls"><select id="translateFrom" aria-label="Ausgangssprache"><option value="en">Englisch</option><option value="de">Deutsch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select><button id="swapLang" type="button" title="Sprachen tauschen" aria-label="Sprachen tauschen">⇄</button><select id="translateTo" aria-label="Zielsprache"><option value="de">Deutsch</option><option value="en">Englisch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select></div><button id="translateButton" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h9M8.5 5c0 4-2 7-5 8M6 9c1 2 3 4 6 5M14 19l4-10 4 10M15.5 16h5"/></svg>Auswahl übersetzen</button><div id="translateStatus" role="status" aria-live="polite"></div><div id="translateResult" class="translateResult"></div></section>
    </div>
    <div class="pane" data-name="look" hidden>
    <section id="branding" class="widget">
      <div class="widgetTitle"><span class="widgetHead"><span class="widgetIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg></span>Logo</span></div>
      <p>Eigenes PNG-, JPG-, WEBP- oder GIF-Bild auswählen (max. 2 MB). Es bleibt lokal gespeichert.</p>
      <div class="logoRow">
        <img id="logoPreview" alt="Aktuelles Logo">
        <div class="logoFields">
          <input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Eigenes Logo auswählen">
          <button id="resetLogo" type="button">Standardlogo wiederherstellen</button>
          <div id="logoStatus" role="status" aria-live="polite"></div>
        </div>
      </div>
    </section>
    </div>
    </div>
    <footer id="footer">
    <div id="updateStatus" role="status" aria-live="polite"></div>
    <button id="updateButton" type="button" hidden>Update installieren</button>
    <section id="radio" aria-label="VexoraHost Radio">
      <div class="radioTop">
        <span class="radioBadge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>
          <span class="eq"><i></i><i></i><i></i><i></i></span>
        </span>
        <div class="radioMeta"><div id="radioTitle">VexoraHost Radio</div><div id="radioStatus" aria-live="polite">Bereit</div></div>
      </div>
      <div class="radioRow">
        <audio id="radioAudio" preload="none" src="https://stream.laut.fm/vexorahost"></audio>
        <button id="radioPlay" type="button">▶ Abspielen</button>
        <svg class="volIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"/></svg>
        <input id="radioVolume" type="range" min="0" max="1" step="0.05" aria-label="Radio-Lautstärke">
        <span id="radioVolPct" aria-hidden="true">70%</span>
      </div>
    </section>
    </footer>
  </div>`;

  const panel = root.getElementById("panel");
  const pluginList = root.getElementById("pluginList");
  const openLogo = root.getElementById("openLogo");
  const logoPreview = root.getElementById("logoPreview");
  const defaultLogo = chrome.runtime.getURL("logo.svg");
  const versionPill = root.getElementById("versionPill");
  try {
    const version = chrome.runtime.getManifest?.().version;
    if (version) versionPill.textContent = `v${version}`;
  } catch (error) { console.error("[MalvoCord] Version", error); }
  const renderLogo = () => {
    const source = typeof saved._logoDataUrl === "string" && saved._logoDataUrl ? saved._logoDataUrl : defaultLogo;
    openLogo.src = source;
    if (logoPreview) logoPreview.src = source;
  };
  openLogo.addEventListener("error", () => {
    if (openLogo.src !== defaultLogo) { delete saved._logoDataUrl; save(); renderLogo(); }
  });
  renderLogo();
  root.getElementById("logoFile").onchange = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const status = root.getElementById("logoStatus");
    if (!new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]).has(file.type)) { status.textContent = "Bitte PNG, JPG, WEBP oder GIF auswählen."; event.target.value = ""; return; }
    if (file.size > 2 * 1024 * 1024) { status.textContent = "Das Bild darf höchstens 2 MB groß sein."; event.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => { saved._logoDataUrl = String(reader.result || ""); save(); renderLogo(); status.textContent = "Eigenes Logo gespeichert."; };
    reader.onerror = () => { status.textContent = "Das Bild konnte nicht geladen werden."; };
    reader.readAsDataURL(file);
    event.target.value = "";
  };
  root.getElementById("resetLogo").onclick = () => { delete saved._logoDataUrl; save(); renderLogo(); root.getElementById("logoStatus").textContent = "Standardlogo wiederhergestellt."; };
  const radioAudio = root.getElementById("radioAudio");
  const radioButton = root.getElementById("radioPlay");
  const radioStatus = root.getElementById("radioStatus");
  const radioVolume = root.getElementById("radioVolume");
  const notesInput = root.getElementById("notesInput");
  const notesSaved = root.getElementById("notesSaved");
  notesInput.value = saved._notes || "";
  let notesTimer;
  notesInput.addEventListener("input", () => {
    saved._notes = notesInput.value;
    notesSaved.textContent = "Speichert…";
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => { save(); notesSaved.textContent = "Gespeichert"; }, 250);
  });
  notesInput.addEventListener("change", () => {
    clearTimeout(notesTimer);
    saved._notes = notesInput.value;
    save(); notesSaved.textContent = "Gespeichert";
  });
  addEventListener("pagehide", () => { clearTimeout(notesTimer); saved._notes = notesInput.value; save(); }, { once: true });

  const availableZones = [
    ["Europe/Berlin", "Berlin"], ["Europe/Vienna", "Wien"], ["Europe/Zurich", "Zürich"],
    ["Europe/London", "London"], ["Europe/Paris", "Paris"], ["Europe/Amsterdam", "Amsterdam"],
    ["Europe/Madrid", "Madrid"], ["Europe/Rome", "Rom"], ["Europe/Warsaw", "Warschau"],
    ["Europe/Stockholm", "Stockholm"], ["Europe/Moscow", "Moskau"], ["Europe/Istanbul", "Istanbul"],
    ["America/New_York", "New York"], ["America/Chicago", "Chicago"], ["America/Denver", "Denver"],
    ["America/Los_Angeles", "Los Angeles"], ["America/Toronto", "Toronto"], ["America/Sao_Paulo", "São Paulo"],
    ["America/Mexico_City", "Mexiko-Stadt"], ["Asia/Dubai", "Dubai"], ["Asia/Kolkata", "Neu-Delhi"],
    ["Asia/Bangkok", "Bangkok"], ["Asia/Singapore", "Singapur"], ["Asia/Shanghai", "Shanghai"],
    ["Asia/Tokyo", "Tokio"], ["Asia/Seoul", "Seoul"], ["Australia/Sydney", "Sydney"],
    ["Pacific/Auckland", "Auckland"], ["Africa/Cairo", "Kairo"], ["Africa/Johannesburg", "Johannesburg"], ["UTC", "UTC"]
  ];
  const zoneSelect = root.getElementById("zoneSelect");
  const clockList = root.getElementById("clockList");
  saved._worldZones = Array.isArray(saved._worldZones) ? saved._worldZones : ["Europe/Berlin", "America/New_York", "Asia/Tokyo"];
  for (const [zone, name] of availableZones) {
    const option = document.createElement("option");
    option.value = zone; option.textContent = name; zoneSelect.append(option);
  }
  const clockFormatters = new Map();
  const clockEntries = [];
  const formatZoneTime = zone => {
    let formatter = clockFormatters.get(zone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat("de-DE", { timeZone: zone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
      clockFormatters.set(zone, formatter);
    }
    return formatter.format(new Date());
  };
  const updateClocks = () => {
    for (const [zone, time] of clockEntries) {
      try { time.textContent = formatZoneTime(zone); }
      catch { time.textContent = "Ungültige Zeitzone"; }
    }
  };
  const renderClock = () => {
    clockList.replaceChildren();
    clockEntries.length = 0;
    if (!saved._worldZones.length) {
      const empty = document.createElement("div");
      empty.className = "clockEmpty";
      empty.textContent = "Noch keine Uhr hinzugefügt.";
      clockList.append(empty);
      return;
    }
    for (const zone of saved._worldZones) {
      const name = availableZones.find(item => item[0] === zone)?.[1] || zone;
      const row = document.createElement("div");
      row.className = "clockRow";
      const label = document.createElement("span");
      label.className = "clockName"; label.textContent = name;
      const time = document.createElement("span");
      time.className = "clockTime"; time.textContent = "–";
      const remove = document.createElement("button");
      remove.className = "removeZone"; remove.type = "button"; remove.textContent = "×";
      remove.setAttribute("aria-label", `${name} entfernen`);
      remove.onclick = () => { saved._worldZones = saved._worldZones.filter(item => item !== zone); save(); renderClock(); };
      row.append(label, time, remove); clockList.append(row);
      clockEntries.push([zone, time]);
    }
    updateClocks();
  };
  root.getElementById("addZone").onclick = () => {
    if (!saved._worldZones.includes(zoneSelect.value)) {
      saved._worldZones.push(zoneSelect.value); save(); renderClock();
    }
  };
  renderClock();
  const clockTimer = setInterval(updateClocks, 1000);
  addEventListener("pagehide", () => clearInterval(clockTimer), { once: true });

  radioAudio.volume = Number.isFinite(saved._radioVolume) ? Math.min(1, Math.max(0, saved._radioVolume)) : 0.7;
  const radioSection = root.getElementById("radio");
  const radioVolPct = root.getElementById("radioVolPct");
  const renderVolume = () => {
    const pct = Math.round(radioAudio.volume * 100);
    radioVolume.value = String(radioAudio.volume);
    radioVolume.style.setProperty("--vol", `${pct}%`);
    if (radioVolPct) radioVolPct.textContent = `${pct}%`;
  };
  renderVolume();
  const setRadioPlaying = playing => radioSection.classList.toggle("playing", playing);
  radioButton.onclick = async () => {
    if (!radioAudio.paused) { radioAudio.pause(); return; }
    radioStatus.textContent = "Verbinde…";
    try { await radioAudio.play(); }
    catch (error) {
      setRadioPlaying(false);
      radioButton.textContent = "▶ Abspielen";
      radioStatus.textContent = "Stream konnte nicht gestartet werden.";
      console.error("[MalvoCord] Radio", error);
    }
  };
  radioAudio.addEventListener("playing", () => { radioButton.textContent = "⏸⏸ Pause"; radioStatus.textContent = "Läuft"; setRadioPlaying(true); });
  radioAudio.addEventListener("pause", () => { radioButton.textContent = "▶ Abspielen"; setRadioPlaying(false); if (!radioAudio.error) radioStatus.textContent = "Pausiert"; });
  radioAudio.addEventListener("waiting", () => { radioStatus.textContent = "Puffer…"; });
  radioAudio.addEventListener("error", () => { setRadioPlaying(false); radioButton.textContent = "▶ Abspielen"; radioStatus.textContent = "Stream nicht erreichbar."; });
  radioVolume.oninput = () => {
    radioAudio.volume = Math.min(1, Math.max(0, Number(radioVolume.value) || 0));
    saved._radioVolume = radioAudio.volume;
    renderVolume();
    save();
  };
  const checks = new Map();
  for (const p of plugins) {
    const s = saved[p.id] ||= { on: false, value: p.def };
    const box = document.createElement("section");
    box.className = "pluginCard";
    box.dataset.search = `${p.name} ${p.info}`.toLocaleLowerCase();
    box.innerHTML = `<div class="pluginHead"><span class="pluginIcon" aria-hidden="true">${icon(p.icon)}</span><label class="pluginLabel"><span class="pluginName">${p.name}</span><input type="checkbox"></label></div><p>${p.info}</p>`;
    const check = box.querySelector("input");
    checks.set(p.id, check);
    check.checked = s.on;
    check.onchange = () => { s.on = check.checked; save(); apply(p); if (p.id === "deletedLogger") renderDeletedLogs(); };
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
    if (p.id === "deletedLogger") renderDeletedLogs();
  }

  function renderDeletedLogs() {
    const list = root.getElementById("deletedLogs");
    if (!list) return;
    list.replaceChildren();
    const entries = (Array.isArray(saved._deletedLogs) ? saved._deletedLogs : [])
      .filter(entry => entry && typeof entry.text === "string").slice(0, 50);
    for (const entry of entries) {
      const row = document.createElement("div"); row.className = "deletedLog";
      const when = document.createElement("span"); when.textContent = new Date(entry.at || Date.now()).toLocaleString("de-DE");
      const text = document.createElement("span"); text.textContent = entry.text;
      row.append(when, text); list.append(row);
    }
    root.getElementById("deletedLogPanel").hidden = !saved.deletedLogger?.on && !entries.length;
  }
  root.getElementById("clearDeletedLogs").onclick = () => { saved._deletedLogs = []; save(); renderDeletedLogs(); };
  renderDeletedLogs();
  let selectedForTranslation = "";
  const captureSelection = () => {
    const selection = getSelection()?.toString().trim();
    if (selection) selectedForTranslation = selection;
  };
  document.addEventListener("mouseup", captureSelection, true);
  document.addEventListener("keyup", captureSelection, true);
  document.addEventListener("selectionchange", captureSelection);
  const translateFrom = root.getElementById("translateFrom");
  const translateTo = root.getElementById("translateTo");
  const translateButton = root.getElementById("translateButton");
  translateButton.addEventListener("mousedown", event => event.preventDefault());
  root.getElementById("swapLang").onclick = () => {
    [translateFrom.value, translateTo.value] = [translateTo.value, translateFrom.value];
  };
  const decodeEntities = text => {
    if (!/&[a-z#0-9]+;/i.test(text)) return text;
    const doc = new DOMParser().parseFromString(text, "text/html");
    return doc.body.textContent || text;
  };
  translateButton.onclick = async () => {
    const status = root.getElementById("translateStatus"), output = root.getElementById("translateResult");
    const text = (getSelection()?.toString().trim() || selectedForTranslation).trim();
    if (!text) { status.textContent = "Markiere zuerst eine Nachricht im Chat."; return; }
    if (new TextEncoder().encode(text).length > 500) { status.textContent = "Bitte höchstens 500 UTF-8-Bytes pro Anfrage markieren."; return; }
    const from = translateFrom.value, to = translateTo.value;
    if (from === to) { output.textContent = text; status.textContent = "Gleiche Sprache – keine Übersetzung nötig."; return; }
    status.textContent = "Übersetze…"; output.textContent = "";
    try {
      const params = new URLSearchParams({ q: text, langpair: `${from}|${to}`, mt: "1" });
      const response = await fetch(`https://api.mymemory.translated.net/get?${params}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const translated = data.responseData?.translatedText;
      if (Number(data.responseStatus) !== 200 || !translated) throw new Error(data.responseDetails || "Übersetzung nicht verfügbar.");
      if (/MYMEMORY WARNING/i.test(translated)) throw new Error("MyMemory-Limit erreicht. Bitte später erneut versuchen.");
      output.textContent = decodeEntities(translated); status.textContent = "Fertig.";
    } catch (error) { status.textContent = `Übersetzung fehlgeschlagen: ${error.message}`; }
  };

  const customPlugins = () => Array.isArray(saved._customPlugins) ? saved._customPlugins : (saved._customPlugins = []);
  const storeList = root.getElementById("storeList"), storeStatus = root.getElementById("storeStatus");
  let storePlugins = [];
  const makeCard = (title, description, detail, iconName = "puzzle") => {
    const card = document.createElement("div"); card.className = "managerCard";
    const head = document.createElement("div"); head.className = "managerHead";
    const iconEl = document.createElement("span"); iconEl.className = "mcIcon"; iconEl.setAttribute("aria-hidden", "true"); iconEl.innerHTML = icon(iconName);
    const text = document.createElement("div"); text.style.minWidth = "0";
    const name = document.createElement("div"); name.className = "managerTitle"; name.textContent = title;
    const meta = document.createElement("div"); meta.className = "managerMeta"; meta.textContent = detail;
    text.append(name, meta); head.append(iconEl, text);
    const info = document.createElement("div"); info.className = "managerInfo"; info.textContent = description;
    card.append(head, info); return card;
  };
  const renderCustom = () => {
    for (const old of [...pluginList.querySelectorAll(".customCard")]) old.remove();
    for (const plugin of customPlugins()) {
      const card = makeCard(plugin.name, plugin.description, `v${plugin.version} · ${plugin.type === "css" ? "CSS" : "Kürzel"}`, plugin.type === "css" ? "code" : "slash");
      card.classList.add("customCard"); card.dataset.search = `${plugin.name} ${plugin.description} ${plugin.id}`.toLocaleLowerCase();
      const actions = document.createElement("div"); actions.className = "managerActions";
      const label = document.createElement("label"); label.textContent = "Aktiv";
      const check = document.createElement("input"); check.type = "checkbox"; check.checked = !!plugin.enabled;
      check.onchange = () => { plugin.enabled = check.checked; applyCustomPlugin(plugin); save(); };
      label.append(check);
      const exportButton = document.createElement("button"); exportButton.type = "button"; exportButton.textContent = "Exportieren";
      exportButton.onclick = () => { const blob = new Blob([JSON.stringify({ id: plugin.id, name: plugin.name, description: plugin.description, version: plugin.version, type: plugin.type, code: plugin.code }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${plugin.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
      const removeButton = document.createElement("button"); removeButton.type = "button"; removeButton.textContent = "Entfernen"; removeButton.className = "danger";
      removeButton.onclick = () => { applyCustomPlugin({ ...plugin, enabled: false }); saved._customPlugins = customPlugins().filter(item => item.id !== plugin.id); save(); renderCustom(); renderStore(); };
      actions.append(label, exportButton, removeButton); card.append(actions); pluginList.append(card); applyCustomPlugin(plugin);
    }
  };
  const installPackage = raw => {
    const normalized = normalizePlugin(raw), current = customPlugins().find(item => item.id === normalized.id);
    const installed = { ...normalized, enabled: current ? !!current.enabled : true };
    if (current) Object.assign(current, installed); else saved._customPlugins.push(installed);
    save(); applyCustomPlugin(installed); renderCustom(); renderStore(); return installed;
  };
  const renderStore = () => {
    storeList.replaceChildren();
    const query = root.getElementById("search").value.trim().toLocaleLowerCase();
    for (const raw of storePlugins) {
      let plugin; try { plugin = normalizePlugin(raw); } catch { continue; }
      if (!`${plugin.name} ${plugin.description} ${plugin.id}`.toLocaleLowerCase().includes(query)) continue;
      const current = customPlugins().find(item => item.id === plugin.id);
      const card = makeCard(plugin.name, plugin.description, `Store-Version ${plugin.version} · ${plugin.type === "css" ? "CSS" : "Kürzel"}`, plugin.type === "css" ? "code" : "slash");
      const button = document.createElement("button"); button.type = "button"; button.className = "managerButton primary";
      const newer = current && compareVersions(plugin.version, current.version) > 0;
      button.textContent = !current ? "Installieren" : newer ? `Aktualisieren auf ${plugin.version}` : "Installiert";
      button.disabled = !!current && !newer;
      button.onclick = () => { try { installPackage(plugin); storeStatus.textContent = `${plugin.name} installiert.`; } catch (error) { storeStatus.textContent = error.message; } };
      card.append(button); storeList.append(card);
    }
    if (!storeList.children.length) {
      const empty = document.createElement("div"); empty.className = "managerInfo";
      empty.textContent = query ? "Keine Store-Plugins gefunden." : "";
      if (empty.textContent) storeList.append(empty);
    }
  };
  const loadStore = async () => {
    storeStatus.textContent = "Lade Plugin-Store…";
    for (const url of ["https://raw.githubusercontent.com/lukasrickes540-oss/malvo-plagin/main/plugin-store.json", chrome.runtime.getURL("plugin-store.json")]) {
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.schemaVersion !== 1 || !Array.isArray(data.plugins)) throw new Error("Ungültiger Store-Katalog.");
        storePlugins = data.plugins; storeStatus.textContent = `${storePlugins.length} Plugins verfügbar.`; renderStore(); return;
      } catch (error) { storeStatus.textContent = `Store lädt lokal: ${error.message}`; }
    }
    storeStatus.textContent = "Plugin-Store konnte nicht geladen werden.";
  };
  renderCustom();
  root.getElementById("refreshStore").onclick = loadStore;
  root.getElementById("createPlugin").onclick = () => {
    try { const plugin = installPackage({ id: root.getElementById("devId").value, name: root.getElementById("devName").value, description: root.getElementById("devDescription").value, version: root.getElementById("devVersion").value, type: root.getElementById("devType").value, code: root.getElementById("devCode").value }); root.getElementById("devStatus").textContent = `${plugin.name} installiert.`; }
    catch (error) { root.getElementById("devStatus").textContent = error.message; }
  };
  root.getElementById("importPlugin").onclick = () => root.getElementById("importFile").click();
  root.getElementById("importFile").onchange = async e => { const file = e.target.files?.[0]; if (!file) return; try { const plugin = installPackage(JSON.parse(await file.text())); root.getElementById("devStatus").textContent = `${plugin.name} importiert.`; } catch (error) { root.getElementById("devStatus").textContent = `Import fehlgeschlagen: ${error.message}`; } e.target.value = ""; };
  const setTab = tab => { for (const button of root.querySelectorAll("#pluginTabs [data-tab]")) button.setAttribute("aria-selected", String(button.dataset.tab === tab)); pluginList.hidden = tab !== "installed"; root.getElementById("storePane").hidden = tab !== "store"; root.getElementById("developerPane").hidden = tab !== "developer"; root.getElementById("disableAll").hidden = tab !== "installed"; if (tab === "store" && !storePlugins.length) loadStore(); };
  root.getElementById("pluginTabs").onclick = e => { const button = e.target.closest("[data-tab]"); if (button) setTab(button.dataset.tab); };
  root.getElementById("search").addEventListener("input", e => {
    const query = e.target.value.trim().toLocaleLowerCase();
    for (const box of pluginList.children) box.hidden = !box.dataset.search.includes(query);
    renderStore();
  });
  root.getElementById("disableAll").onclick = () => {
    for (const p of plugins) {
      saved[p.id].on = false;
      checks.get(p.id).checked = false;
      apply(p);
    }
    for (const plugin of customPlugins()) { plugin.enabled = false; applyCustomPlugin(plugin); }
    renderCustom();
    save();
  };

  root.getElementById("mainTabs").onclick = e => {
    const button = e.target.closest("[data-pane]");
    if (!button) return;
    for (const tab of root.querySelectorAll("#mainTabs [data-pane]")) tab.setAttribute("aria-selected", String(tab === button));
    for (const pane of root.querySelectorAll(".pane")) pane.hidden = pane.dataset.name !== button.dataset.pane;
    root.getElementById("body").scrollTop = 0;
  };

  const toggle = () => { panel.hidden = !panel.hidden; };
  root.getElementById("close").onclick = () => { panel.hidden = true; };
  const updateStatus = root.getElementById("updateStatus");
  const updateButton = root.getElementById("updateButton");
  const openButton = root.getElementById("open");
  let manualUpdate = false;
  const onUpdateStatus = () => {
    const raw = document.documentElement.getAttribute("data-malvocord-update-status");
    if (!raw) return;
    try {
      const status = JSON.parse(raw);
      updateStatus.textContent = status.message || "";
      updateButton.hidden = !["downloading", "ready"].includes(status.state);
      updateButton.disabled = status.state !== "ready";
      updateButton.textContent = status.state === "ready" ? "Jetzt installieren" : "Update wird geladen…";
      openButton.dataset.update = status.state === "ready" ? "ready" : status.state === "downloading" ? "downloading" : "";
      if (manualUpdate) panel.hidden = false;
      if (["current", "error", "installing", "ready"].includes(status.state)) manualUpdate = false;
    } catch (error) { console.error("[MalvoCord] Update-Status", error); }
  };
  const updateObserver = new MutationObserver(onUpdateStatus);
  updateObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-malvocord-update-status"] });
  onUpdateStatus();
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
    manualUpdate = true;
    updateStatus.textContent = "Suche nach Updates…";
    updateButton.hidden = true;
    panel.hidden = false;
    document.documentElement.setAttribute("data-malvocord-update-request", "check");
  };
  document.addEventListener("keydown", onUpdateCommand, true);

  const BUTTON_SIZE = 48;
  const panelSize = () => ({
    width: panel.offsetWidth || Math.min(400, innerWidth - 24),
    height: panel.offsetHeight || Math.min(660, innerHeight - 150)
  });
  const applyPanelSize = () => {
    const savedSize = saved._panelSize;
    if (!savedSize || !Number.isFinite(savedSize.w) || !Number.isFinite(savedSize.h)) return;
    panel.style.width = `${Math.max(300, Math.min(innerWidth - 24, savedSize.w))}px`;
    panel.style.height = `${Math.max(320, Math.min(innerHeight - 24, savedSize.h))}px`;
  };
  applyPanelSize();
  const setPanelPosition = (x, y) => {
    const size = panelSize();
    x = Math.max(0, Math.min(Math.max(0, innerWidth - size.width), x));
    y = Math.max(0, Math.min(Math.max(0, innerHeight - size.height), y));
    panel.style.left = `${x}px`; panel.style.top = `${y}px`;
    panel.style.right = "auto"; panel.style.bottom = "auto";
    saved._panelPosition = { x, y };
  };
  const placeButtonWithPanel = () => {
    const size = panelSize();
    const x = saved._panelPosition?.x ?? innerWidth - 16 - size.width;
    const y = saved._panelPosition?.y ?? innerHeight - 144 - size.height;
    const bx = Math.max(0, Math.min(innerWidth - BUTTON_SIZE, x + size.width - BUTTON_SIZE));
    let by = y + size.height + 12;
    if (by + BUTTON_SIZE > innerHeight) by = y - BUTTON_SIZE - 8;
    by = Math.max(0, Math.min(innerHeight - BUTTON_SIZE, by));
    openButton.style.left = `${bx}px`; openButton.style.top = `${by}px`;
    openButton.style.right = "auto"; openButton.style.bottom = "auto";
    saved._buttonPosition = { x: bx, y: by };
  };
  const placePanelWithButton = () => {
    const size = panelSize();
    const button = saved._buttonPosition || { x: innerWidth - 60, y: innerHeight - 88 };
    const x = button.x - size.width + BUTTON_SIZE;
    let y = button.y - size.height - 12;
    if (y < 0) y = button.y + BUTTON_SIZE + 8;
    setPanelPosition(x, y);
  };

  const savedPanel = saved._panelPosition;
  if (savedPanel && Number.isFinite(savedPanel.x) && Number.isFinite(savedPanel.y)) {
    setPanelPosition(savedPanel.x, savedPanel.y);
    placeButtonWithPanel();
  } else if (saved._buttonPosition && Number.isFinite(saved._buttonPosition.x) && Number.isFinite(saved._buttonPosition.y)) {
    const bx = Math.max(0, Math.min(innerWidth - BUTTON_SIZE, saved._buttonPosition.x));
    const by = Math.max(0, Math.min(innerHeight - BUTTON_SIZE, saved._buttonPosition.y));
    openButton.style.left = `${bx}px`;
    openButton.style.top = `${by}px`;
    openButton.style.right = "auto"; openButton.style.bottom = "auto";
    saved._buttonPosition = { x: bx, y: by };
    placePanelWithButton();
  }
  save();

  let lastInlineSize = null;
  const panelResizeObserver = new ResizeObserver(() => {
    if (panel.hidden) return;
    const w = Math.round(parseFloat(panel.style.width));
    const h = Math.round(parseFloat(panel.style.height));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 200 || h < 200) return;
    const key = `${w}x${h}`;
    if (key === lastInlineSize) return;
    lastInlineSize = key;
    saved._panelSize = { w, h };
    save();
    if (saved._panelPosition) setPanelPosition(saved._panelPosition.x, saved._panelPosition.y);
    placeButtonWithPanel();
    save();
  });
  panelResizeObserver.observe(panel);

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
    const x = Math.max(0, Math.min(innerWidth - BUTTON_SIZE, drag.x + dx));
    const y = Math.max(0, Math.min(innerHeight - BUTTON_SIZE, drag.y + dy));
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
  openButton.addEventListener("pointercancel", () => { drag = null; didDrag = false; });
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
  panelHeader.addEventListener("pointercancel", () => { panelDrag = null; });
  addEventListener("resize", () => {
    if (saved._panelPosition) {
      setPanelPosition(saved._panelPosition.x, saved._panelPosition.y);
      placeButtonWithPanel();
    } else if (saved._buttonPosition) {
      saved._buttonPosition.x = Math.max(0, Math.min(innerWidth - BUTTON_SIZE, saved._buttonPosition.x));
      saved._buttonPosition.y = Math.max(0, Math.min(innerHeight - BUTTON_SIZE, saved._buttonPosition.y));
      openButton.style.left = `${saved._buttonPosition.x}px`;
      openButton.style.top = `${saved._buttonPosition.y}px`;
      placePanelWithButton();
    }
    save();
  });
  // Tasten im Menü nicht an die Seite weiterreichen
  panel.addEventListener("keydown", e => { if (e.key === "Escape") panel.hidden = true; e.stopPropagation(); });
  addEventListener("keydown", e => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing && e.code === "KeyM") {
      e.preventDefault();
      toggle();
    }
  });

  /* ---------- 文A Translate Plugin (Vencord-Style) ---------- */
  (() => {
    const btn = document.createElement("button");
    btn.id = "mc-translate-btn";
    btn.type = "button";
    btn.textContent = "文A";
    btn.title = "Translate";
    const tip = document.createElement("div");
    tip.id = "mc-translate-tip";
    tip.textContent = "Translate";
    const panelEl = document.createElement("div");
    panelEl.id = "mc-translate-panel";
    panelEl.innerHTML = `<div class="mc-row">
      <select data-src aria-label="Ausgangssprache"><option value="auto">Auto</option><option value="en">Englisch</option><option value="de">Deutsch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select>
      <button class="mc-go" type="button">Übersetzen</button>
      <button class="mc-close" type="button" aria-label="Schließen">×</button>
    </div>
    <div class="mc-row" style="margin-top:6px">
      <select data-dst aria-label="Zielsprache"><option value="de">Deutsch</option><option value="en">Englisch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select>
    </div>
    <div class="mc-src"></div>
    <div class="mc-out"></div>
    <div class="mc-status"></div>`;
    document.documentElement.append(btn, tip, panelEl);

    const srcSel = panelEl.querySelector("[data-src]");
    const dstSel = panelEl.querySelector("[data-dst]");
    const goBtn  = panelEl.querySelector(".mc-go");
    const closeBtn = panelEl.querySelector(".mc-close");
    const srcBox = panelEl.querySelector(".mc-src");
    const outBox = panelEl.querySelector(".mc-out");
    const statusBox = panelEl.querySelector(".mc-status");

    let currentText = "";
    let hideTimer;

    const findMessage = target => target instanceof Element
      ? (target.closest("[data-message-id]") || target.closest('[data-testid*="message-content" i]') || target.closest('[class*="messageContent" i]'))
      : null;

    const showFor = target => {
      const msg = findMessage(target);
      if (!msg) return;
      const text = (msg.innerText || msg.textContent || "").trim();
      if (!text) return;
      currentText = text;
      clearTimeout(hideTimer);
      const rect = msg.getBoundingClientRect();
      const bx = Math.max(4, Math.min(innerWidth - 34, rect.right - 32));
      const by = Math.max(4, Math.min(innerHeight - 34, rect.top + 4));
      btn.style.left = bx + "px";
      btn.style.top = by + "px";
      btn.style.display = "flex";
      tip.style.left = (bx + 30) + "px";
      tip.style.top = (by - 2) + "px";
      tip.style.display = "block";
    };

    const hideAll = () => {
      btn.style.display = "none";
      tip.style.display = "none";
    };

    const onOver = e => { if (e.target !== btn && !panelEl.contains(e.target) && e.target !== tip) showFor(e.target); else clearTimeout(hideTimer); };
    const onOut = e => {
      if (!findMessage(e.target) || e.relatedTarget === btn || btn.contains(e.relatedTarget) || panelEl.contains(e.relatedTarget)) return;
      hideTimer = setTimeout(hideAll, 200);
    };

    document.addEventListener("pointerover", onOver, true);
    document.addEventListener("pointerout", onOut, true);

    btn.addEventListener("mousedown", e => e.preventDefault());
    btn.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      tip.style.display = "none";
      srcBox.textContent = currentText;
      outBox.textContent = "";
      statusBox.textContent = "";
      panelEl.style.display = "block";
      const br = btn.getBoundingClientRect();
      const pw = panelEl.offsetWidth || 320;
      const ph = panelEl.offsetHeight || 220;
      panelEl.style.left = Math.max(8, Math.min(innerWidth - pw - 8, br.left - pw + 34)) + "px";
      panelEl.style.top = Math.max(8, Math.min(innerHeight - ph - 8, br.bottom + 8)) + "px";
    });

    closeBtn.onclick = () => { panelEl.style.display = "none"; };

    goBtn.onclick = async () => {
      const text = currentText;
      if (!text) { statusBox.textContent = "Kein Text markiert."; return; }
      const src = srcSel.value;
      const dst = dstSel.value;
      if (src === dst) { outBox.textContent = text; statusBox.textContent = "Gleiche Sprache."; return; }
      statusBox.textContent = "Übersetze…"; outBox.textContent = "";
      try {
        const sl = src === "auto" ? "auto" : src;
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(dst)}&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        const translated = (data[0] || []).map(part => part[0]).join("");
        outBox.textContent = translated || "(leer)";
        statusBox.textContent = "Fertig.";
      } catch (err) {
        statusBox.textContent = "Fehler: " + err.message;
      }
    };
  })();
})();
