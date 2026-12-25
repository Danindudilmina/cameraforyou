window.measure = async (paths, widths = [320, 360, 390, 430, 768, 1024, 1440], o = {}) => {
  const lum = (c) => { const a = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); const rgba = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = "#000"; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const nm = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") || e.innerText || e.value || e.name || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  const wait = (ms) => new Promise((r) => { const c = new MessageChannel(), t = performance.now(); c.port1.onmessage = () => performance.now() - t < ms ? c.port2.postMessage(0) : r(); c.port2.postMessage(0); });
  const one = async (path) => {
    const f = document.createElement("iframe"); f.style.cssText = `position:absolute;left:0;top:0;border:0;width:${widths[0]}px;height:${o.height ?? 780}px`; document.body.append(f); await new Promise((r) => { f.onload = r; f.src = path; setTimeout(r, 15000); }); await wait(o.settle ?? 700);
    const w = f.contentWindow, d = f.contentDocument, out = { path, issues: {} }; if (!d?.body) { f.remove(); return { path, error: "no page" }; } const add = (k, v, wd) => { const m = (out.issues[k] ??= {}); (m[v] ??= []).push(wd); };
    if (o.scale) { d.documentElement.style.fontSize = `${o.scale}%`; await wait(150); }
    out.title = d.title.slice(0, 50); out.h1 = d.querySelectorAll("h1").length; out.lang = d.documentElement.lang;
    for (const wd of widths) {
      f.style.width = `${wd}px`; await wait(90); const de = d.documentElement; if (de.scrollWidth > wd + 1) add("SIDEWAYS", `page is ${de.scrollWidth} wide`, wd);
      const vis = (e) => { if (!e.getClientRects().length) return false; const s = w.getComputedStyle(e); return s.visibility !== "hidden" && s.opacity !== "0"; };
      for (const e of d.body.querySelectorAll("*")) {
        if (!vis(e) || e.closest("[aria-hidden=true],svg,.sr-only")) continue; const s = w.getComputedStyle(e), r = e.getBoundingClientRect();
        if (r.width > 2 && r.right > wd + 1 && !/^(HTML|BODY)$/.test(e.tagName)) { let p = e.parentElement, inside = false; while (p && p !== d.body) { const ps = w.getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(ps.overflowX)) { inside = true; break; } p = p.parentElement; } if (!inside && s.position !== "fixed") add("past the edge", nm(e), wd); }
        if (e.matches("a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=switch],summary")) {
          if (/checkbox|radio|file/.test(e.type || "") || (e.tagName === "A" && s.display === "inline")) { /* text links and boxes with labels */ } else if (wd <= 430 && (r.height < 43.5 || r.width < 43.5) && r.width > 1 && r.height > 1) add("small to tap", `${nm(e)} ${Math.round(r.width)}x${Math.round(r.height)}`, wd);
          const named = (e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.innerText || e.title || e.querySelector?.("img[alt]:not([alt=''])")?.alt || "").trim(); if (/^(A|BUTTON)$/.test(e.tagName) && !named) add("no name for screen readers", e.outerHTML.slice(0, 90), wd); if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) { if (!(e.labels?.length || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby"))) add("field without label", nm(e), wd); if (parseFloat(s.fontSize) < 16 && wd <= 430 && !/checkbox|radio/.test(e.type)) add("field text under 16px", `${nm(e)} ${s.fontSize}`, wd); }
        }
        if (e.tagName === "IMG" && !e.hasAttribute("alt")) add("picture without description", e.src.slice(-50), wd);
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) continue; const fs = parseFloat(s.fontSize); if (fs < (o.scale ? 0 : 12)) add("text under 12px", `${nm(e)} ${fs}`, wd);
        if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow === "ellipsis" && s.display !== "inline") add("text cut with …", nm(e), wd);
        if (wd === 390 || wd === 1440) { let bg = null, p = e; while (p) { const b = rgba(w.getComputedStyle(p).backgroundColor); if (b[3] > 0.98) { bg = b; break; } if (b[3] > 0 || w.getComputedStyle(p).backgroundImage !== "none") { bg = "mixed"; break; } p = p.parentElement; } if (Array.isArray(bg)) { const c = rgba(s.color); const L1 = lum(c.slice(0, 3)), L2 = lum(bg.slice(0, 3)), ra = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), big = fs >= 24 || (fs >= 18.66 && +s.fontWeight >= 700); if (ra < (big ? 3 : 4.5) && !e.closest("[disabled],[aria-disabled=true]")) add("low contrast", `${nm(e)} ${ra.toFixed(2)}`, wd); } }
      }
    }
    f.remove(); return out;
  };
  const res = []; for (let i = 0; i < paths.length; i += 4) res.push(...await Promise.all(paths.slice(i, i + 4).map(one)));
  return res.map((r) => r.error ? `${r.path}: ${r.error}` : `## ${r.path} [${r.title}] h1=${r.h1}\n` + Object.entries(r.issues).map(([k, m]) => `  ${k}: ` + Object.entries(m).slice(0, o.max ?? 6).map(([v, ws]) => `${v} @${ws.length === widths.length ? "all" : ws.join()}`).join(" ; ") + (Object.keys(m).length > (o.max ?? 6) ? ` … +${Object.keys(m).length - (o.max ?? 6)}` : "")).join("\n")).join("\n");
};
