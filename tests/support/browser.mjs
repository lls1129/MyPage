// A small driver for real, headless Chrome. Clicks, taps and typing go
// through the browser's own input pipeline, so a button that is covered,
// disabled or off screen fails here the same way it would for a person.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventually, patience, sleep } from "./patience.mjs";

function findChrome() {
  const names = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  const hit = names.find((p) => p && fs.existsSync(p));
  if (!hit) throw new Error("Google Chrome isn't installed (or set CHROME_PATH to where it is).");
  return hit;
}

export async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "my-world-chrome-"));
  const proc = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${dir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--enable-unsafe-swiftshader", // WebGL without a graphics card
      // A mouse that can hover, also on a server that has none. (Tabs that
      // are phones don't get one.)
      "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
      ...(process.env.CI ? ["--no-sandbox"] : []),
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  // (Also when the tests are stopped halfway. It would go on painting for hours.)
  process.once("exit", () => proc.kill());
  const url = await new Promise((ok, no) => {
    let text = "";
    proc.stderr.on("data", (d) => {
      text += d;
      const m = text.match(/DevTools listening on (ws:\S+)/);
      if (m) ok(m[1]);
    });
    proc.once("exit", () => no(new Error(`Chrome quit while starting:\n${text}`)));
    setTimeout(() => no(new Error("Chrome did not start")), 20000 * patience()).unref();
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = () => no(new Error("couldn't connect to Chrome"));
  });

  let nextId = 0;
  const waiting = new Map();
  const listeners = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const p = waiting.get(d.id);
      clearTimeout(p?.timer);
      waiting.delete(d.id);
      if (d.error) p?.no(new Error(`${p.method}: ${d.error.message}`));
      else p?.ok(d.result);
    } else if (d.sessionId) listeners.get(d.sessionId)?.(d);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      const id = ++nextId;
      // A page that is just being replaced may never answer.
      const timer = setTimeout(() => {
        waiting.delete(id);
        no(new Error(`no answer from Chrome: ${method} ${JSON.stringify(params).slice(0, 160)}`));
      }, (method === "Runtime.evaluate" ? 8000 : 30000) * patience());
      waiting.set(id, { ok, no, method, timer });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  return {
    send,
    listeners,
    async close() {
      await Promise.race([send("Browser.close").catch(() => {}), sleep(2000)]);
      proc.kill();
      await sleep(200);
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}

const KEYS = { Escape: 27, Enter: 13, ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38, Backspace: 8, Tab: 9, End: 35, Home: 36, " ": 32 };

/**
 * One tab in its own private window. `el` arguments below are JavaScript
 * expressions that find an element in the page. `flat`: a browser without 3D,
 * where /explore shows a flat map. Drawing globes is a lot of work without a
 * graphics card, so use it wherever the globe itself doesn't matter.
 */
export async function openTab(chrome, { width = 1280, height = 800, phone = false, flat = false, cookies = [], timezone = null } = {}) {
  const { browserContextId } = await chrome.send("Target.createBrowserContext");
  const { targetId } = await chrome.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
  const cdp = (method, params) => chrome.send(method, params, sessionId);

  const pretended = []; // [start of an address, what to answer]
  const problems = []; // console errors, uncaught exceptions, failed requests
  const requests = [];
  const dialogs = []; // text of every confirm() / alert()
  let answer = true;
  chrome.listeners.set(sessionId, ({ method, params: p }) => {
    if (method === "Runtime.consoleAPICalled" && p.type === "error") {
      problems.push("console: " + p.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    } else if (method === "Runtime.exceptionThrown") {
      problems.push("exception: " + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).slice(0, 300));
    } else if (method === "Network.responseReceived" && p.response.status >= 400) {
      problems.push(`http ${p.response.status} ${p.response.url.slice(0, 200)}`);
    } else if (method === "Network.requestWillBeSent") {
      requests.push({ url: p.request.url, method: p.request.method, headers: p.request.headers, body: p.request.postData });
    } else if (method === "Fetch.requestPaused") {
      const answer = pretended.find(([start]) => p.request.url.startsWith(start))?.[1](new URL(p.request.url));
      const headers = [{ name: "Access-Control-Allow-Origin", value: "*" }, { name: "Content-Type", value: "application/json" }];
      const done = answer
        ? cdp("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: headers, body: Buffer.from(JSON.stringify(answer)).toString("base64") })
        : cdp("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" });
      done.catch(() => {});
    } else if (method === "Page.javascriptDialogOpening") {
      dialogs.push(p.message);
      cdp("Page.handleJavaScriptDialog", { accept: answer }).catch(() => {});
    }
  });
  for (const d of ["Page", "Runtime", "Network", "DOM"]) await cdp(`${d}.enable`);
  // Tests only talk to this computer; pictures from elsewhere just don't load.
  const block = (...urls) => cdp("Network.setBlockedURLs", { urls: ["https://*", ...urls] });
  await block();
  /** Answer in place of an outside service that the page asks by itself.
   *  `answer` gets the address; nothing means "can't be reached". */
  const pretend = async (start, answer) => {
    pretended.push([start, answer]);
    await cdp("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
    await cdp("Network.setBlockedURLs", { urls: [] });
  };
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone });
  await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  if (phone) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
  if (timezone) await cdp("Emulation.setTimezoneOverride", { timezoneId: timezone });
  if (cookies.length) await cdp("Network.setCookies", { cookies });
  if (flat) {
    await cdp("Page.addScriptToEvaluateOnNewDocument", {
      source: "const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:get.call(this,k,...a)}",
    });
  }
  // Notices when a press lands on something else than `click` below wanted.
  await cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: `addEventListener("pointerdown", () => { window.__pressed = (window.__pressed ?? 0) + 1; }, true);
      addEventListener("click", () => { window.__clicked = (window.__clicked ?? 0) + 1; }, true);
      for (const press of ["mousedown", "mouseup", "touchstart"]) addEventListener(press, ({ target }) => {
      if (!window.__wanted) return;
      let e = null;
      try { e = window.__wanted(); } catch {}
      if (e ? e.contains(target) || target.contains(e) : press === "mouseup" /* pressing may make it go away */) return;
      const r = e?.getBoundingClientRect();
      window.__missed ??= (r ? "it went to " + Math.round(r.x + r.width / 2) + "," + Math.round(r.y + r.height / 2) : "it was gone")
        + ", and the press landed on " + (target.closest("button,a,[data-photo-id]") ?? target).outerHTML.slice(0, 160);
    }, true);`,
  });

  const evaluate = async (expression) => {
    // Elements can't travel out of the page; "true" says it was found.
    const code = `(v=>v instanceof Node?true:v)(${expression})`;
    const r = await cdp("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  /** Wait until an expression is truthy; false when time runs out. */
  const until = async (expression, ms) =>
    (await eventually(
      () =>
        evaluate(expression).catch((e) => {
          if (e.message.startsWith("SyntaxError")) throw new Error(`${e.message}\n        in ${expression}`); // never true
          return false; // the page is changing
        }),
      ms
    )) || false;
  const READY =
    "document.readyState==='complete' && [...document.querySelectorAll('button,a')].some(b=>Object.keys(b).some(k=>k.startsWith('__reactProps')))";
  const goto = async (url) => {
    await cdp("Page.navigate", { url }); // done once the new page has begun
    return until(READY, 30000);
  };
  /** Where an element is, once it can be used: it has stopped moving, nothing
   *  covers it, it isn't switched off, and the page's code has reached it. */
  const box = async (el) => {
    const look = (scroll) =>
      evaluate(
        `(()=>{const e=${el}; if(!e) return null; if(${scroll}) e.scrollIntoView({block:'center',behavior:'instant'});
          const r=e.getBoundingClientRect(); if(!r.width) return null; const x=r.x+r.width/2,y=r.y+r.height/2;
          const top=document.elementFromPoint(x,y);
          const covered=!top||!(e.contains(top)||top.contains(e)), off=!!e.closest(':disabled'), early=!Object.keys(e).some(k=>k.startsWith('__react'));
          return {x,y,w:r.width,h:r.height,left:r.x,top:r.y,free:!covered&&!off&&!early,why:covered?'it stays covered':off?'it stays switched off':early?'the code never reached it':'it never came to rest'}})()`
      );
    const began = Date.now();
    let last = null;
    let still = 0;
    while (Date.now() - began < 8000 * patience()) {
      // What it is in may not be there yet either: "null" has no querySelector.
      const now = await look(!last?.free).catch((e) => {
        if (!e.message.startsWith("TypeError")) throw e;
        return null;
      });
      const same = now && last && Math.abs(now.x - last.x) < 1 && Math.abs(now.y - last.y) < 1 && now.w === last.w;
      still = same && now.free ? still + 1 : 0;
      if (still >= 2) return now;
      last = now;
      await sleep(40);
    }
    throw new Error(`${last?.why ?? "not on the page"}: ${el}`);
  };
  const mouse = (type, x, y, extra = {}) =>
    cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
  const hover = async (el) => {
    const r = await box(el);
    await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y });
  };
  /** On a very busy computer the browser sometimes drops a whole touch before
   *  the page gets to see any of it (seen on GitHub on 2026-12-25). That says
   *  nothing about the site, so it's done again, and told. One that did arrive
   *  is never repeated, whatever came of it. */
  const arrives = async (press, what) => {
    for (let n = 1; ; n++) {
      await evaluate("(window.__before=window.__pressed??0)");
      await press();
      // (A new page knows nothing of it: then it did arrive.)
      const there = await until("window.__before===undefined||(window.__pressed??0)>window.__before", 1500);
      if (there || n === 3) return;
      console.log(`  (the browser dropped a press, so it's done again: ${what.slice(0, 110)})`);
    }
  };
  /** What a finger does, one after the other. A real one doesn't wait for the
   *  page to answer. When this did, a busy computer took more than half a
   *  second between down and up, and Chrome on Linux most likely took that for a long
   *  press: taps and strokes came to nothing. */
  const finger = async (...steps) => {
    const sent = [];
    for (const [type, at] of steps) {
      sent.push(cdp("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] }));
      await sleep(8);
    }
    await Promise.all(sent);
  };
  /** When the last stroke of a finger ended. On Linux, Chrome makes no click of
   *  a tap that comes less than half a second after a quick stroke, on an empty
   *  page as well (measured on GitHub's computer on 2026-12-25; not on a Mac). */
  let stroked = 0;
  /** One stroke through all these points, with a finger or the mouse. */
  const stroke = (points) =>
    arrives(async () => {
      const [first, ...rest] = points;
      if (phone) await finger(["touchStart", first], ...rest.map((s) => ["touchMove", s]), ["touchEnd"]).then(() => (stroked = Date.now()));
      else {
        await mouse("mousePressed", first.x, first.y);
        for (const s of rest) await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", ...s, button: "left", buttons: 1 });
        await mouse("mouseReleased", points.at(-1).x, points.at(-1).y);
      }
    }, "a stroke");
  const click = async (el, again = false) => {
    if (phone) await sleep(Math.max(0, stroked + 700 - Date.now()));
    const r = await box(el);
    const button = await evaluate(`(window.__missed=null,window.__wanted=()=>${el},window.__clicks=window.__clicked??0,!!(${el}).closest?.("button,a"))`);
    await arrives(async () => {
      if (phone) await finger(["touchStart", r], ["touchEnd"]);
      else {
        await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y });
        await mouse("mousePressed", r.x, r.y);
        await mouse("mouseReleased", r.x, r.y);
      }
    }, el);
    await sleep(80);
    if (button && !(await until("window.__clicks===undefined||(window.__clicked??0)>window.__clicks", 700))) {
      // (After a stroke that happens on GitHub's computer, see above. A person
      // would tap once more. A button that is broken stays so.)
      const more = phone && !again && Date.now() - stroked < 5000 && (await evaluate(`!!(${el})`).catch(() => false));
      console.log(`  (a press arrived, but the browser made no click of it${more ? ", so it's done again" : ""}: ${el.slice(0, 110)})`);
      if (more) return click(el, true);
    }
    const missed = await evaluate("(window.__wanted=null,window.__missed)").catch(() => null /* on its way to another page */);
    // It stands where it stood, and still the press went elsewhere: that's the
    // browser and not the page (once in thousands, on 2026-12-25). Not twice.
    if (missed?.startsWith(`it went to ${Math.round(r.x)},${Math.round(r.y)},`) && !again) {
      console.log(`  (the browser pressed beside it, so it's done again: ${el.slice(0, 110)})`);
      // (A page that draws a lot shows late that it was scrolled.)
      await evaluate("Promise.race([new Promise(r=>setTimeout(r,2500)),new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))]).then(()=>1)").catch(() => {});
      await sleep(200);
      return click(el, true);
    }
    if (missed) throw new Error(`the page moved during a click at ${Math.round(r.x)},${Math.round(r.y)} on ${el}: ${missed}`);
  };
  // Modifiers: 1 alt, 2 ctrl, 4 ⌘, 8 shift. `command`: what the browser
  // itself does with that key in a text field ("undo"), if anything.
  const key = async (k, modifiers = 0, command = null) => {
    const code = KEYS[k] ?? k.toUpperCase().charCodeAt(0);
    const text = modifiers ? undefined : k === "Enter" ? "\r" : k.length === 1 ? k : undefined;
    const name = k === " " ? "Space" : k.length === 1 ? `Key${k.toUpperCase()}` : k;
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: name, windowsVirtualKeyCode: code, modifiers, text, commands: command ? [command] : [] });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: name, windowsVirtualKeyCode: code, modifiers });
    await sleep(80);
  };
  const type = (text) => cdp("Input.insertText", { text });
  /** Replace what's in a text field, the way a person would. */
  const fill = async (el, text) => {
    await click(el);
    await evaluate(`(${el}).select?.()`);
    if (text === "") await key("Backspace");
    else await type(text);
    await sleep(40);
  };
  /** Set a native control (select, date) and tell React about it. */
  const choose = (el, value) =>
    evaluate(
      `(()=>{const e=${el}; const p=Object.getPrototypeOf(e); Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return e.value})()`
    );
  const attach = async (selector, files) => {
    const { root } = await cdp("DOM.getDocument");
    const { nodeId } = await cdp("DOM.querySelector", { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`no file field: ${selector}`);
    await cdp("DOM.setFileInputFiles", { nodeId, files });
  };
  const screenshot = async (file) => {
    const r = await cdp("Page.captureScreenshot", { format: "png" });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  };

  /** Pretend to be somewhere, and allow the site to know. */
  const standAt = async (latitude, longitude) => {
    await chrome.send("Browser.grantPermissions", { permissions: ["geolocation"], browserContextId });
    await cdp("Emulation.setGeolocationOverride", { latitude, longitude, accuracy: 100 });
  };

  /** Save what this window downloads in a folder. */
  const downloadTo = (folder) => {
    fs.mkdirSync(folder, { recursive: true });
    return chrome.send("Browser.setDownloadBehavior", { behavior: "allow", browserContextId, downloadPath: folder });
  };

  return {
    /** Make these addresses (with * for anything) fail to load. */
    block,
    pretend,
    cdp, evaluate, until, goto, box, mouse, hover, click, stroke, key, type, fill, choose, attach, screenshot, standAt, downloadTo,
    problems, requests, dialogs,
    /** What to answer to confirm() from now on. */
    answerDialogs: (yes) => (answer = yes),
    /** Close the private window, so that it doesn't slow down the others. */
    close: () => chrome.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}),
  };
}

/** How well a text can be read on what is behind it. (4.5 is good, below 3 is bad.) */
export const contrast = (p, el) =>
  p.evaluate(`(()=>{
    const g=Object.assign(document.createElement('canvas'),{width:1,height:1}).getContext('2d',{willReadFrequently:true});
    const paint=(layers)=>{g.clearRect(0,0,1,1);for(const c of layers){g.fillStyle=c;g.fillRect(0,0,1,1)}return [...g.getImageData(0,0,1,1).data].slice(0,3)};
    const light=(c)=>c.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const el=${el},layers=[];for(let e=el;e;e=e.parentElement)layers.unshift(getComputedStyle(e).backgroundColor);
    const [a,b]=[light(paint(layers)),light(paint([...layers,getComputedStyle(el).color]))].sort((x,y)=>y-x);
    return Math.round((a+.05)/(b+.05)*10)/10})()`);

/** Finder for a visible element by its text. */
export const byText = (text, selector = "button,a") =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.getClientRects().length&&e.textContent.trim().toLowerCase().includes(${JSON.stringify(text.toLowerCase())}))[0]`;
