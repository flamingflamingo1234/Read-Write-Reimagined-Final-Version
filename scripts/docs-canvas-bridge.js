// Google Docs paints its document rather than exposing ordinary text nodes.
// Observe text drawn by this page; do not impersonate an approved extension,
// fetch the document, transmit text, or alter its drawing output.
(() => {
  if (globalThis.__rwDocsCanvasCapture) return;
  globalThis.__rwDocsCanvasCapture = true;
  const surfaces = new Map();
  let surfaceId = 0;
  const records = (canvas) => {
    let item = surfaces.get(canvas);
    if (!item || item.width !== canvas.width || item.height !== canvas.height) {
      item = { id: ++surfaceId, width: canvas.width, height: canvas.height, lines: new Map() };
      surfaces.set(canvas, item);
    }
    if (surfaces.size > 24) surfaces.delete(surfaces.keys().next().value);
    return item.lines;
  };
  const bounds = (matrix, x, y, width, height) => {
    const points = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]
      .map(([px, py]) => ({ x: matrix.a * px + matrix.c * py + matrix.e, y: matrix.b * px + matrix.d * py + matrix.f }));
    const left = Math.min(...points.map(p => p.x)), top = Math.min(...points.map(p => p.y));
    const right = Math.max(...points.map(p => p.x)), bottom = Math.max(...points.map(p => p.y));
    return { left, top, width: right - left, height: bottom - top };
  };
  const prototype = globalThis.CanvasRenderingContext2D?.prototype;
  if (!prototype) return;
  const fillText = prototype.fillText, clearRect = prototype.clearRect, drawImage = prototype.drawImage;
  prototype.fillText = function(text, x, y, maxWidth) {
    const result = Reflect.apply(fillText, this, arguments);
    try {
      const value = String(text).slice(0, 12000);
      if (!value.trim() || this.globalAlpha === 0) return result;
      const metrics = this.measureText(value);
      const ascent = metrics.actualBoundingBoxAscent || parseFloat(this.font) || 12;
      const descent = metrics.actualBoundingBoxDescent || 3;
      let originX = Number(x);
      if (this.textAlign === "center") originX -= metrics.width / 2;
      else if (this.textAlign === "right" || this.textAlign === "end") originX -= metrics.width;
      const originY = this.textBaseline === "top" ? Number(y)
        : this.textBaseline === "middle" ? Number(y) - (ascent + descent) / 2 : Number(y) - ascent;
      const scale = maxWidth && metrics.width > maxWidth ? maxWidth / metrics.width : 1;
      const matrix = this.getTransform();
      const words = [...value.matchAll(/\S+/gu)].map(match => {
        const prefix = this.measureText(value.slice(0, match.index)).width * scale;
        const width = this.measureText(match[0]).width * scale;
        return { text: match[0], ...bounds(matrix, originX + prefix, originY, width, ascent + descent) };
      });
      const lines = records(this.canvas);
      lines.set(`${Math.round(originX * 10)}:${Math.round(originY * 10)}`, words);
      if (lines.size > 2000) lines.delete(lines.keys().next().value);
    } catch { /* Never interrupt Google Docs drawing. */ }
    return result;
  };
  prototype.clearRect = function(x, y, width, height) {
    const result = Reflect.apply(clearRect, this, arguments);
    try {
      const cleared = bounds(this.getTransform(), x, y, width, height);
      const lines = records(this.canvas);
      for (const [key, words] of lines) {
        if (words.some(word => word.left < cleared.left + cleared.width && word.left + word.width > cleared.left
          && word.top < cleared.top + cleared.height && word.top + word.height > cleared.top)) lines.delete(key);
      }
    } catch { /* Drawing must remain unchanged. */ }
    return result;
  };
  prototype.drawImage = function(image, ...args) {
    const result = Reflect.apply(drawImage, this, arguments);
    try {
      const source = surfaces.get(image);
      if (source && [2, 4, 8].includes(args.length)) {
        const matrix = this.getTransform();
        const lines = records(this.canvas);
        const [sx, sy, sw, sh, dx, dy, dw, dh] = args.length === 8 ? args
          : [0, 0, source.width, source.height, args[0], args[1], args[2] ?? source.width, args[3] ?? source.height];
        for (const [key, words] of source.lines) {
          const visible = words.filter(word => word.left >= sx - 1 && word.top >= sy - 1
            && word.left + word.width <= sx + sw + 1 && word.top + word.height <= sy + sh + 1);
          lines.set(`copy:${dx}:${dy}:${key}`, visible.map(word => ({
            text: word.text, ...bounds(matrix, dx + (word.left - sx) * dw / sw,
              dy + (word.top - sy) * dh / sh, word.width * dw / sw, word.height * dh / sh),
          })));
        }
      }
    } catch { /* Preserve original rendering. */ }
    return result;
  };
  const editors = new WeakMap();
  let editorId = 0;
  const project = (canvas, surface, word) => {
    if (!canvas.isConnected) return null;
    const editor = canvas.closest(".kix-appview-editor, .kix-page, .kix-canvas-tile-content");
    if (!editor) return null;
    const viewport = (canvas.closest(".kix-appview-editor") || editor).getBoundingClientRect();
    const scroll = canvas.closest(".kix-appview-editor") || editor;
    if (!editors.has(scroll)) editors.set(scroll, ++editorId);
    const rect = canvas.getBoundingClientRect(), style = getComputedStyle(canvas);
    if (!rect.width || !rect.height || !surface.width || !surface.height || style.visibility === "hidden" || style.display === "none" || style.opacity === "0") return null;
    const x = rect.left + word.left * rect.width / surface.width;
    const y = rect.top + word.top * rect.height / surface.height;
    const left = Math.max(0, viewport.left, x), top = Math.max(0, viewport.top, y);
    const right = Math.min(innerWidth, viewport.right, x + word.width * rect.width / surface.width);
    const bottom = Math.min(innerHeight, viewport.bottom, y + word.height * rect.height / surface.height);
    if (right <= left || bottom <= top) return null;
    return { text: word.text, left, top, right, bottom, width: right - left, height: bottom - top,
      docLeft: x - viewport.left + scroll.scrollLeft, docTop: y - viewport.top + scroll.scrollTop,
      editorWidth: viewport.width, editorHeight: viewport.height, editorId: editors.get(scroll) };
  };
  const lineContexts = new WeakMap();
  const context = line => {
    if (!lineContexts.has(line)) lineContexts.set(line, line.map(word => word.text).join("\u0000"));
    return lineContexts.get(line);
  };
  const validId = id => typeof id === "string" && /^[a-z0-9-]{1,80}$/i.test(id);
  document.addEventListener("rw-docs-word-rect-request", event => {
    try {
      const { id, anchor } = JSON.parse(event.detail);
      if (!validId(id) || !Array.isArray(anchor) || anchor.length !== 9) return;
      const [sid, key, index, text, x, y, width, height, sourceEditor] = anchor;
      if (!Number.isInteger(index) || index < 0 || typeof text !== "string" || text.length > 12000
        || typeof key !== "string" || ![sid, x, y, width, height, sourceEditor].every(Number.isFinite)) return;
      let match = null, ambiguous = false;
      for (const [canvas, surface] of surfaces) {
        if (!canvas.isConnected) continue;
        for (const line of surface.lines.values()) {
          if (!line[index] || context(line) !== text) continue;
          const rect = project(canvas, surface, line[index]);
          if (!rect || rect.editorId !== sourceEditor || Math.abs(rect.docLeft - x) > 2 || Math.abs(rect.docTop - y) > 2
            || Math.abs(rect.editorWidth - width) > 2 || Math.abs(rect.editorHeight - height) > 2) continue;
          if (match && (Math.abs(match.left - rect.left) > 2 || Math.abs(match.top - rect.top) > 2)) { ambiguous = true; break; }
          match = rect;
        }
        if (ambiguous) break;
      }
      document.dispatchEvent(new CustomEvent("rw-docs-word-rect-response", { detail: JSON.stringify({ id, rect: ambiguous ? null : match }) }));
    } catch { /* Invalid page messages never affect rendering or speech. */ }
  });
  document.addEventListener("rw-docs-visible-text-request", (event) => {
    const id = typeof event.detail === "string" ? event.detail : "";
    if (!/^[a-z0-9-]{1,80}$/i.test(id)) return;
    const words = [];
    for (const [canvas, surface] of surfaces) {
      if (!canvas.isConnected) continue;
      for (const [key, line] of surface.lines) for (const [index, word] of line.entries()) {
        const rect = project(canvas, surface, word);
        if (rect && words.length < 4000) {
          words.push({ ...rect, anchor: [surface.id, key, index, context(line), rect.docLeft, rect.docTop, rect.editorWidth, rect.editorHeight, rect.editorId] });
        }
      }
    }
    words.sort((a, b) => Math.abs(a.top - b.top) < Math.min(a.height, b.height) / 2 ? a.left - b.left : a.top - b.top);
    document.dispatchEvent(new CustomEvent("rw-docs-visible-text-response", { detail: JSON.stringify({ id, words }) }));
  });
})();
