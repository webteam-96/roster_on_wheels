// NEW CMR PDF = a picture of the report page itself (user 2026-11-10: "page preview and PDF must be the same").
// The report element (Design A or Design B) is drawn with html2canvas and laid on A4 pages. Page breaks are
// only taken between blocks / table rows ([data-pdf-block] elements and <tr>), never through text; a heading
// ([data-pdf-keep], table head) always moves to the next page with what follows it (user 2026-11-30). A block
// taller than a page is cut at a blank line. Each page gets a small footer. The same PDF is downloaded, or sent with
// "Upload to District" to be emailed (reportPdfBase64, user 2026-11-13).

import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export async function downloadReportPdf(el: HTMLElement, fileName: string, footerLeft: string) {
  (await buildReportPdf(el, footerLeft)).save(fileName);
}

/** The same PDF as Download, as base64 (no "data:" prefix) - sent with Upload to District for the email. */
export async function reportPdfBase64(el: HTMLElement, footerLeft: string): Promise<string> {
  const uri = (await buildReportPdf(el, footerLeft)).output("datauristring");
  return uri.slice(uri.indexOf(",") + 1);
}

// html2canvas 1.4 cannot read the oklab / oklch colours Tailwind 4 writes ("unsupported color function"), so the
// PDF failed (QA 14 Dec, BUG-024). In its copy of the page, every such colour is set inline as the same rgba.
const MODERN_COLOR = /\b(?:okl(?:ab|ch)|lab|lch|color)\([^()]*\)/g;
const COLOR_PROPS = ["color", "background-color", "background-image", "border-top-color", "border-right-color",
  "border-bottom-color", "border-left-color", "outline-color", "text-decoration-color", "box-shadow", "text-shadow", "fill", "stroke",
  "column-rule-color"];

function toRgbColors(doc: Document) {
  const ctx = doc.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const seen = new Map<string, string>();
  const rgba = (c: string) => {
    let v = seen.get(c);
    if (v === undefined) {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      v = `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`;
      seen.set(c, v);
    }
    return v;
  };
  const win = doc.defaultView;
  if (!win) return;
  doc.querySelectorAll<HTMLElement | SVGElement>("*").forEach((node) => {
    const cs = win.getComputedStyle(node);
    for (const prop of COLOR_PROPS) {
      const val = cs.getPropertyValue(prop);
      if (val && MODERN_COLOR.test(val)) node.style.setProperty(prop, val.replace(MODERN_COLOR, rgba), "important");
      MODERN_COLOR.lastIndex = 0;
    }
  });
}

async function buildReportPdf(el: HTMLElement, footerLeft: string): Promise<jsPDF> {
  const scale = 2;
  // html2canvas measures each font's baseline with a hidden 1px <img>; Tailwind makes every img display:block, which
  // drew all text lower than on the page - cut headings, numbers over their labels (user 2026-11-30).
  const fix = document.createElement("style");
  fix.textContent = 'body > div > img[src^="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP"] { display: inline !important; }';
  document.head.appendChild(fix);
  let canvas: HTMLCanvasElement;
  try { canvas = await html2canvas(el, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: el.scrollWidth, onclone: toRgbColors }); }
  finally { fix.remove(); }

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210, pageH = 297, footerMm = 10, topMm = 8;    // topMm = the white margin of page 2 onwards
  const pxPerMm = canvas.width / pageW;                       // image fills the page width
  const page1Max = Math.floor((pageH - footerMm) * pxPerMm);   // canvas px that fit above the footer
  const pageMax = Math.floor((pageH - footerMm - topMm) * pxPerMm);

  // Allowed break points (canvas px from the top): the bottom of every block / row, except headings (they stay with
  // what follows) and any line that would run through another block (two cards side by side, one taller).
  const top = el.getBoundingClientRect().top;
  const SEL = "[data-pdf-block], tr";
  const blocks = Array.from(el.querySelectorAll<HTMLElement>(SEL)).map((b) => {
    const r = b.getBoundingClientRect();
    const keep = b.hasAttribute("data-pdf-keep") || !!b.closest("thead")
      || (b.tagName === "TR" && b.children.length === 1 && (b.children[0] as HTMLTableCellElement).colSpan > 1);
    return { y0: Math.round((r.top - top) * scale), y1: Math.round((r.bottom - top) * scale), keep, leaf: !b.querySelector(SEL) };
  });
  const leaves = blocks.filter((b) => b.leaf);
  const breaks = Array.from(new Set(blocks.filter((b) => !b.keep).map((b) => b.y1)))
    .filter((y) => y > 0 && y < canvas.height
      && !leaves.some((b) => b.y0 < y - 2 && b.y1 > y + 2)           // cuts through a block
      && !leaves.some((b) => b.keep && Math.abs(b.y1 - y) <= 2))     // right after a heading
    .sort((a, b) => a - b);

  // A block taller than a page: the lowest place above y with no text on it (a run of identical pixel rows).
  const ctx0 = canvas.getContext("2d")!;
  const blankLineAbove = (y: number, min: number) => {
    const h = y - min;
    if (h < 12) return y;
    const px = new Uint32Array(ctx0.getImageData(0, min, canvas.width, h).data.buffer);
    let run = 0;
    for (let r = h - 1; r > 0; r--) {
      let same = true;
      for (let x = 0; x < canvas.width; x++) if (px[r * canvas.width + x] !== px[(r - 1) * canvas.width + x]) { same = false; break; }
      run = same ? run + 1 : 0;
      if (run >= 6) return min + r + 3;
    }
    return y;
  };

  // Page 2 onwards starts at its first line: the white space above it is dropped (topMm is the margin).
  const skipWhite = (y: number) => {
    const h = Math.min(240, canvas.height - y);
    if (h <= 0) return y;
    const px = new Uint32Array(ctx0.getImageData(0, y, canvas.width, h).data.buffer);
    let i = 0;
    while (i < px.length && px[i] === 0xffffffff) i++;
    return y + Math.floor(i / canvas.width);
  };

  const slices: [number, number][] = [];
  let start = 0;
  while (start < canvas.height - 2) {
    if (slices.length > 0) start = skipWhite(start);
    const max = slices.length === 0 ? page1Max : pageMax;
    const limit = start + max;
    // The last few lines never go alone to one more page: the last page is made up to 8% smaller to hold them.
    if (start + max * 1.08 >= canvas.height) { slices.push([start, canvas.height]); break; }
    const fit = breaks.filter((b) => b > start + max * 0.4 && b <= limit);   // keep pages at least 40% full
    const end = fit.length ? fit[fit.length - 1] : blankLineAbove(limit, start + Math.floor(max * 0.4));
    slices.push([start, end]);
    start = end;
  }

  slices.forEach(([y0, y1], i) => {
    if (i > 0) doc.addPage();
    const k = Math.min(1, (i > 0 ? pageMax : page1Max) / (y1 - y0));   // 1, or a little less on the last page
    const part = document.createElement("canvas");
    part.width = canvas.width; part.height = y1 - y0;
    const ctx = part.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, part.width, part.height);
    ctx.drawImage(canvas, 0, y0, canvas.width, y1 - y0, 0, 0, canvas.width, y1 - y0);
    doc.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", (pageW - pageW * k) / 2, i > 0 ? topMm : 0, pageW * k, (y1 - y0) / pxPerMm * k);

    doc.setDrawColor(226, 232, 240); doc.line(10, pageH - 8.5, pageW - 10, pageH - 8.5);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(100, 116, 139);
    doc.text(footerLeft.replace(/[^\x00-\xff]/g, "-"), 10, pageH - 4.5);
    doc.text(`Page ${i + 1} of ${slices.length}`, pageW - 10, pageH - 4.5, { align: "right" });
  });

  return doc;
}
