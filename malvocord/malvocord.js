(async () => {
  "use strict";
  const KEY = "malvocord";
  const saved = (await chrome.storage.local.get(KEY))[KEY] || {};
  if (!Array.isArray(saved._customPlugins)) saved._customPlugins = [];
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
      id: "streamer", name: "Streamer-Modus", info: "Verschleiert erkannte private Chats, Nachrichtentexte und Namen während des Streamens.",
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
      id: "copyMessages", name: "Nachrichten kopieren", info: "Zeigt beim Darüberfahren über eine Nachricht einen Kopieren-Knopf.",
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
      id: "deletedLogger", name: "Deleted Message Logger", info: "Merkt lokal bis zu 50 angezeigte Nachrichten, wenn sie aus dem Chat entfernt werden.",
      start() {
        const observer = new MutationObserver(records => {
          for (const record of records) for (const node of record.removedNodes) {
            if (!(node instanceof Element)) continue;
            const candidates = [];
            if (node.matches?.('[data-message-id], [class*="messageContent" i], [data-testid*="message-content" i]')) candidates.push(node);
            candidates.push(...(node.querySelectorAll?.('[data-message-id], [class*="messageContent" i], [data-testid*="message-content" i]') || []));
            for (const item of candidates) {
              const text = (item.innerText || item.textContent || "").trim().slice(0, 1000);
              if (!text) continue;
              saved._deletedLogs = Array.isArray(saved._deletedLogs) ? saved._deletedLogs : [];
              if (saved._deletedLogs.some(entry => entry.text === text && Date.now() - entry.at < 5000)) continue;
              saved._deletedLogs.unshift({ text, at: Date.now() });
              saved._deletedLogs = saved._deletedLogs.slice(0, 50);
              save(); renderDeletedLogs();
            }
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => observer.disconnect();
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
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font-family:"Segoe UI",system-ui,sans-serif}
    #open{position:fixed;right:16px;bottom:88px;z-index:2147483647;width:44px;height:44px;border:0;border-radius:14px;background:transparent;color:#fff;font-weight:700;cursor:grab;touch-action:none;user-select:none;padding:0;overflow:hidden}#open img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}#open:active{cursor:grabbing}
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
    .widget{margin-top:10px;padding:10px;border:1px solid #322f44;border-radius:10px;background:#111018}
    .widgetTitle{display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:700}
    #notesInput{width:100%;min-height:84px;max-height:180px;margin-top:8px;padding:8px;resize:vertical;border:1px solid #322f44;border-radius:8px;background:#0f0e15;color:inherit}
    #notesSaved{font-size:10px;font-weight:400;color:#a9a5bd}
    #logoFile{display:block;width:100%;margin-top:8px;font-size:11px;color:#a9a5bd}
    #resetLogo{margin-top:7px;padding:6px 8px;border:1px solid #39354b;border-radius:6px;background:#242131;color:inherit;cursor:pointer;font-size:11px}
    #logoStatus{min-height:14px;margin-top:5px;font-size:11px;color:#a9a5bd}
    #deletedLogs{max-height:150px;overflow:auto;margin-top:8px;font-size:11px}
    .deletedLog{padding:6px 0;border-top:1px solid #322f44;overflow-wrap:anywhere}
    #clearDeletedLogs{margin-top:7px;padding:5px 8px;border:1px solid #39354b;border-radius:6px;background:#242131;color:inherit;cursor:pointer;font-size:11px}
    #translateControls{display:flex;align-items:center;gap:6px;margin-top:8px}
    #translateControls select{flex:1;min-width:0;padding:6px;border:1px solid #322f44;border-radius:7px;background:#0f0e15;color:inherit}
    #zoneControls{display:flex;gap:6px;margin-top:8px}
    #zoneSelect{flex:1;min-width:0;padding:7px;border:1px solid #322f44;border-radius:7px;background:#0f0e15;color:inherit}
    #addZone{padding:7px 9px;border:0;border-radius:7px;background:#7c5cff;color:#fff;cursor:pointer}
    .clockRow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:7px;border-top:1px solid #322f44}
    .clockName{font-size:12px;color:#a9a5bd}
    .clockTime{font-variant-numeric:tabular-nums;font-weight:600}
    .removeZone{border:0;background:transparent;color:#a9a5bd;font-size:17px;cursor:pointer}
    #search{width:100%;margin-top:10px;padding:8px;border-radius:8px;border:1px solid #322f44;background:#0f0e15;color:inherit}
    #disableAll{width:100%;margin-top:8px;padding:8px;border:1px solid #39354b;border-radius:8px;background:#242131;color:inherit;cursor:pointer}
    #pluginTabs{display:flex;gap:5px;margin-top:8px}
    #pluginTabs button{flex:1;padding:7px 4px;border:1px solid #39354b;border-radius:7px;background:#242131;color:inherit;cursor:pointer;font-size:11px}
    #pluginTabs button[aria-selected=true]{border-color:#7c5cff;background:#33275e}
    #storeStatus,#devStatus{margin-top:8px;font-size:11px;color:#a9a5bd}
    .managerCard{padding:10px 0;border-top:1px solid #322f44}
    .managerTitle{font-weight:600;font-size:13px}
    .managerInfo{margin-top:3px;color:#a9a5bd;font-size:11px}
    .managerActions{display:flex;gap:6px;margin-top:7px}
    .managerActions button,.managerButton{padding:6px 8px;border:1px solid #39354b;border-radius:6px;background:#242131;color:inherit;cursor:pointer;font-size:11px}
    .managerActions button:disabled{opacity:.55;cursor:default}
    #developerPane input,#developerPane select,#developerPane textarea{width:100%;margin-top:6px;padding:7px;border:1px solid #322f44;border-radius:7px;background:#0f0e15;color:inherit}
    #developerPane textarea{min-height:110px;resize:vertical;font-family:Consolas,monospace;font-size:12px}
    section{padding:12px 0;border-top:1px solid #322f44}
    label{display:flex;justify-content:space-between;gap:12px;font-weight:600;font-size:14px;cursor:pointer}
    input[type=checkbox]{width:18px;height:18px;accent-color:#7c5cff}
    p{margin:4px 0 0;font-size:12px;color:#a9a5bd}
    .value{width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid #322f44;background:#0f0e15;color:inherit}
    textarea.value{min-height:62px;resize:vertical}
    :focus-visible{outline:2px solid #b7a6ff;outline-offset:2px}
    @keyframes in{from{opacity:0;transform:translateY(8px)}}
    @media (prefers-reduced-motion:reduce){#panel{animation:none}}
  
    /* Neues Design */
    [hidden]{display:none!important}
    #panel{display:flex;flex-direction:column;overflow:hidden;padding:0;width:min(380px,calc(100vw - 32px));height:min(620px,calc(100vh - 170px));max-height:calc(100vh - 24px);max-width:calc(100vw - 24px);min-width:300px;min-height:300px;background:#15121f;border-color:#35304b;border-radius:18px;box-shadow:0 18px 50px #0009}
    #panelHeader{flex:none;padding:12px 16px;border:0}
    h2{font-size:19px}
    button{min-height:34px;transition:background-color .15s,filter .15s}
    button:hover:not(:disabled):not(#open){filter:brightness(1.2)}
    #mainTabs{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:0 12px;padding:4px;border-radius:12px;background:#0f0d18}
    #mainTabs button{border:0;border-radius:9px;background:transparent;color:#eeecf6;cursor:pointer;font-weight:600}
    #mainTabs button[aria-selected=true]{background:#7c4dff;color:#fff}
    #body{flex:1;min-height:0;overflow:auto;padding:2px 12px 12px;scrollbar-width:thin;scrollbar-color:#46415c transparent}
    .pane{animation:in .18s ease-out}
    .widget,#pluginList>section,.managerCard{margin-top:10px;padding:12px 14px;border:0;border-radius:13px;background:#1e1a2c}
    p,.managerInfo{color:#b4aec9;line-height:1.5}
    label{align-items:center}
    input[type=checkbox]{appearance:none;flex:none;position:relative;width:44px;height:26px;margin:0;border-radius:13px;background:#46415c;cursor:pointer;transition:background-color .18s}
    input[type=checkbox]::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .18s}
    input[type=checkbox]:checked{background:#7c4dff}
    input[type=checkbox]:checked::after{transform:translateX(18px)}
    #footer{flex:none;border-top:1px solid #35304b;background:#241c40;padding:10px 14px}
    #radio{display:flex;flex-wrap:wrap;align-items:center;column-gap:10px;margin:0;padding:0;border:0;background:none}
    #radioTitle{flex:1}
    #radioRow{order:3;width:100%}
    #radioStatus{margin:0;color:#cfc6f0}
    #updateStatus:empty{display:none}
    #updateStatus{margin:0 0 6px}
    #updateButton{margin:0 0 8px}
    #search{padding:10px 12px}
    @media (prefers-reduced-motion:reduce){.pane{animation:none}button,input[type=checkbox],input[type=checkbox]::after{transition:none}}
  </style>
  <button id="open" title="MalvoCord (Alt+M)" aria-label="MalvoCord öffnen"><img id="openLogo" alt="MalvoCord"></button>
  <div id="panel" role="dialog" aria-label="MalvoCord Einstellungen" hidden>
    <header id="panelHeader"><h2>MalvoCord</h2><button id="close" title="Schließen" aria-label="Schließen">×</button></header>
    <nav id="mainTabs" role="tablist"><button type="button" data-pane="plugins" aria-selected="true">Plugins</button><button type="button" data-pane="tools" aria-selected="false">Werkzeuge</button><button type="button" data-pane="look" aria-selected="false">Aussehen</button></nav>
    <div id="body">
    <div class="pane" data-name="plugins">
    <input id="search" type="search" placeholder="Plugins suchen…" aria-label="Plugins suchen">
    <div id="pluginTabs" role="tablist">
      <button type="button" data-tab="installed" aria-selected="true">Installiert</button>
      <button type="button" data-tab="store" aria-selected="false">Store</button>
      <button type="button" data-tab="developer" aria-selected="false">Entwickeln</button>
    </div>
    <button id="disableAll" type="button">Alle ausschalten</button>
    <div id="pluginList"></div>
    <div id="storePane" hidden>
      <button id="refreshStore" class="managerButton" type="button">Store aktualisieren</button>
      <div id="storeStatus" role="status" aria-live="polite">Store noch nicht geladen.</div>
      <div id="storeList"></div>
    </div>
    <div id="developerPane" hidden>
      <p>Plugins bestehen aus CSS oder Chat-Kürzeln. JavaScript-Code wird nicht ausgeführt.</p>
      <input id="devId" placeholder="ID, z. B. mein-plugin" aria-label="Plugin-ID">
      <input id="devName" placeholder="Pluginname" aria-label="Pluginname">
      <input id="devDescription" placeholder="Beschreibung" aria-label="Beschreibung">
      <input id="devVersion" value="1.0.0" placeholder="Version" aria-label="Version">
      <select id="devType" aria-label="Plugin-Art"><option value="css">CSS</option><option value="snippets">Chat-Kürzel</option></select>
      <textarea id="devCode" placeholder="CSS-Regeln oder /kuerzel=Text" aria-label="Plugin-Inhalt"></textarea>
      <button id="createPlugin" class="managerButton" type="button">Plugin installieren</button>
      <div id="devStatus" role="status" aria-live="polite"></div>
      <input id="importFile" type="file" accept=".json,application/json" hidden>
      <button id="importPlugin" class="managerButton" type="button">Plugin-Paket importieren</button>
    </div>
    </div>
    <div class="pane" data-name="tools" hidden>
    <section id="notesPanel" class="widget">
      <div class="widgetTitle">Mini-Notizblock <span id="notesSaved"></span></div>
      <textarea id="notesInput" maxlength="4000" placeholder="Notiz für dich…"></textarea>
    </section>
    <section id="worldClock" class="widget">
      <div class="widgetTitle">Uhr für deine Community</div>
      <div id="zoneControls">
        <select id="zoneSelect" aria-label="Zeitzone hinzufügen"></select>
        <button id="addZone" type="button">Hinzufügen</button>
      </div>
      <div id="clockList"></div>
    </section>
    <section id="deletedLogPanel" class="widget"><div class="widgetTitle">Gelöschte Nachrichten</div><p>Nur lokal gespeichert, maximal 50 Einträge.</p><div id="deletedLogs"></div><button id="clearDeletedLogs" type="button">Verlauf löschen</button></section>
    <section id="translator" class="widget"><div class="widgetTitle">MALVO Übersetzer</div><p>Markiere Chattext und übersetze ihn auf Knopfdruck. Der markierte Text wird an MyMemory gesendet.</p><div id="translateControls"><select id="translateFrom" aria-label="Ausgangssprache"><option value="en">Englisch</option><option value="de">Deutsch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select><span>→</span><select id="translateTo" aria-label="Zielsprache"><option value="de">Deutsch</option><option value="en">Englisch</option><option value="fr">Französisch</option><option value="es">Spanisch</option><option value="it">Italienisch</option><option value="nl">Niederländisch</option><option value="pl">Polnisch</option><option value="pt">Portugiesisch</option><option value="ru">Russisch</option><option value="ja">Japanisch</option></select></div><button id="translateButton" class="managerButton" type="button">Auswahl übersetzen</button><div id="translateStatus" role="status" aria-live="polite"></div><div id="translateResult" class="managerInfo"></div></section>
    </div>
    <div class="pane" data-name="look" hidden>
    <section id="branding" class="widget"><div class="widgetTitle">Logo</div><p>Eigenes PNG-, JPG-, WEBP- oder GIF-Bild auswählen. Es bleibt lokal gespeichert.</p><input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Eigenes Logo auswählen"><button id="resetLogo" type="button">Standardlogo wiederherstellen</button><div id="logoStatus" role="status" aria-live="polite"></div></section>
    </div>
    </div>
    <footer id="footer">
    <div id="updateStatus" role="status" aria-live="polite"></div>
    <button id="updateButton" type="button" hidden>Update installieren</button>
    <section id="radio" aria-label="VexoraHost Radio">
      <div id="radioTitle">VexoraHost Radio</div>
      <audio id="radioAudio" preload="none" src="https://stream.laut.fm/vexorahost"></audio>
      <div id="radioRow"><button id="radioPlay" type="button">▶ Abspielen</button><input id="radioVolume" type="range" min="0" max="1" step="0.05" aria-label="Radio-Lautstärke"></div>
      <div id="radioStatus" aria-live="polite">Bereit</div>
    </section>
    </footer>
  </div>`;

  const panel = root.getElementById("panel");
  const pluginList = root.getElementById("pluginList");
  const openLogo = root.getElementById("openLogo");
  const defaultLogo = chrome.runtime.getURL("logo.svg");
  const renderLogo = () => { openLogo.src = saved._logoDataUrl || defaultLogo; };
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
    ["Europe/Berlin", "Berlin"], ["Europe/London", "London"], ["Europe/Paris", "Paris"],
    ["America/New_York", "New York"], ["America/Chicago", "Chicago"], ["America/Los_Angeles", "Los Angeles"],
    ["Asia/Tokyo", "Tokyo"], ["Asia/Shanghai", "Shanghai"], ["Asia/Dubai", "Dubai"],
    ["Australia/Sydney", "Sydney"], ["Pacific/Auckland", "Auckland"], ["UTC", "UTC"]
  ];
  const zoneSelect = root.getElementById("zoneSelect");
  const clockList = root.getElementById("clockList");
  saved._worldZones = Array.isArray(saved._worldZones) ? saved._worldZones : ["Europe/Berlin", "America/New_York", "Asia/Tokyo"];
  for (const [zone, name] of availableZones) {
    const option = document.createElement("option");
    option.value = zone; option.textContent = name; zoneSelect.append(option);
  }
  const renderClock = () => {
    clockList.replaceChildren();
    for (const zone of saved._worldZones) {
      const name = availableZones.find(item => item[0] === zone)?.[1] || zone;
      const row = document.createElement("div");
      row.className = "clockRow";
      const label = document.createElement("span");
      label.className = "clockName"; label.textContent = name;
      const time = document.createElement("span");
      time.className = "clockTime";
      try { time.textContent = new Intl.DateTimeFormat("de-DE", { timeZone: zone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date()); }
      catch { time.textContent = "Ungültige Zeitzone"; }
      const remove = document.createElement("button");
      remove.className = "removeZone"; remove.type = "button"; remove.textContent = "×";
      remove.setAttribute("aria-label", `${name} entfernen`);
      remove.onclick = () => { saved._worldZones = saved._worldZones.filter(item => item !== zone); save(); renderClock(); };
      row.append(label, time, remove); clockList.append(row);
    }
  };
  root.getElementById("addZone").onclick = () => {
    if (!saved._worldZones.includes(zoneSelect.value)) {
      saved._worldZones.push(zoneSelect.value); save(); renderClock();
    }
  };
  renderClock();
  const clockTimer = setInterval(renderClock, 1000);
  addEventListener("pagehide", () => clearInterval(clockTimer), { once: true });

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
    for (const entry of (saved._deletedLogs || []).slice(0, 50)) {
      const row = document.createElement("div"); row.className = "deletedLog";
      const when = document.createElement("span"); when.textContent = `${new Date(entry.at).toLocaleString("de-DE")}: `;
      const text = document.createElement("span"); text.textContent = entry.text;
      row.append(when, text); list.append(row);
    }
    root.getElementById("deletedLogPanel").hidden = !saved.deletedLogger?.on && !(saved._deletedLogs || []).length;
  }
  root.getElementById("clearDeletedLogs").onclick = () => { saved._deletedLogs = []; save(); renderDeletedLogs(); };
  renderDeletedLogs();
  let selectedForTranslation = "";
  document.addEventListener("mouseup", () => { const selection = getSelection()?.toString().trim(); if (selection) selectedForTranslation = selection; }, true);
  root.getElementById("translateButton").onclick = async () => {
    const status = root.getElementById("translateStatus"), output = root.getElementById("translateResult");
    const text = selectedForTranslation.trim();
    if (!text) { status.textContent = "Markiere zuerst eine Nachricht im Chat."; return; }
    if (new TextEncoder().encode(text).length > 500) { status.textContent = "Bitte höchstens 500 UTF-8-Bytes pro Anfrage markieren."; return; }
    const from = root.getElementById("translateFrom").value, to = root.getElementById("translateTo").value;
    status.textContent = "Übersetze…"; output.textContent = "";
    try {
      const params = new URLSearchParams({ q: text, langpair: `${from}|${to}`, mt: "1" });
      const response = await fetch(`https://api.mymemory.translated.net/get?${params}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.responseStatus !== 200 || !data.responseData?.translatedText) throw new Error(data.responseDetails || "Übersetzung nicht verfügbar.");
      output.textContent = data.responseData.translatedText; status.textContent = "Fertig.";
    } catch (error) { status.textContent = `Übersetzung fehlgeschlagen: ${error.message}`; }
  };

  const customPlugins = () => Array.isArray(saved._customPlugins) ? saved._customPlugins : (saved._customPlugins = []);
  const storeList = root.getElementById("storeList"), storeStatus = root.getElementById("storeStatus");
  let storePlugins = [];
  const makeCard = (title, description, detail) => {
    const card = document.createElement("div"); card.className = "managerCard";
    const name = document.createElement("div"); name.className = "managerTitle"; name.textContent = title;
    const info = document.createElement("div"); info.className = "managerInfo"; info.textContent = description;
    const meta = document.createElement("div"); meta.className = "managerInfo"; meta.textContent = detail;
    card.append(name, info, meta); return card;
  };
  const renderCustom = () => {
    for (const old of [...pluginList.querySelectorAll(".customCard")]) old.remove();
    for (const plugin of customPlugins()) {
      const card = makeCard(plugin.name, plugin.description, `v${plugin.version} · ${plugin.type === "css" ? "CSS" : "Kürzel"}`);
      card.classList.add("customCard"); card.dataset.search = `${plugin.name} ${plugin.description} ${plugin.id}`.toLocaleLowerCase();
      const actions = document.createElement("div"); actions.className = "managerActions";
      const label = document.createElement("label"); label.textContent = "Aktiv";
      const check = document.createElement("input"); check.type = "checkbox"; check.checked = !!plugin.enabled;
      check.onchange = () => { plugin.enabled = check.checked; applyCustomPlugin(plugin); save(); };
      label.append(check);
      const exportButton = document.createElement("button"); exportButton.type = "button"; exportButton.textContent = "Exportieren";
      exportButton.onclick = () => { const blob = new Blob([JSON.stringify({ id: plugin.id, name: plugin.name, description: plugin.description, version: plugin.version, type: plugin.type, code: plugin.code }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${plugin.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
      const removeButton = document.createElement("button"); removeButton.type = "button"; removeButton.textContent = "Entfernen";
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
      const card = makeCard(plugin.name, plugin.description, `Store-Version ${plugin.version} · ${plugin.type === "css" ? "CSS" : "Kürzel"}`);
      const button = document.createElement("button"); button.type = "button"; button.className = "managerButton";
      const newer = current && compareVersions(plugin.version, current.version) > 0;
      button.textContent = !current ? "Installieren" : newer ? `Aktualisieren auf ${plugin.version}` : "Installiert";
      button.disabled = !!current && !newer;
      button.onclick = () => { try { installPackage(plugin); storeStatus.textContent = `${plugin.name} installiert.`; } catch (error) { storeStatus.textContent = error.message; } };
      card.append(button); storeList.append(card);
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
    width: panel.offsetWidth || Math.min(380, innerWidth - 32),
    height: panel.offsetHeight || Math.min(620, innerHeight - 170)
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
