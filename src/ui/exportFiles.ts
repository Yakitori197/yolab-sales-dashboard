/**
 * Browser-only download helpers. Everything is generated locally from the
 * rendered (aggregate-only) charts; nothing is sent anywhere.
 */

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const INLINE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-opacity',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'font-variant-numeric',
  'display',
  'visibility',
] as const;

/** Clones an on-screen SVG with its computed (theme-resolved) styles inlined. */
function standaloneSvg(svg: SVGSVGElement): { markup: string; width: number; height: number } {
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = [svg, ...svg.querySelectorAll('*')];
  const dst = [clone, ...clone.querySelectorAll('*')];
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const target = dst[i] as SVGElement;
    for (const prop of INLINE_PROPS) target.style.setProperty(prop, cs.getPropertyValue(prop));
    target.removeAttribute('class');
  });
  clone.querySelectorAll('[data-export="skip"]').forEach((n) => n.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  return { markup: new XMLSerializer().serializeToString(clone), width, height };
}

function loadImage(markup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG render failed'));
    };
    img.src = url;
  });
}

export interface PngPanel {
  title: string;
  subtitle?: string;
  svg: SVGSVGElement;
}

/** Renders one or more charts (stacked, each with a title) into a single PNG. */
export async function chartsToPng(panels: PngPanel[], footer: string): Promise<Blob> {
  const scale = 2;
  const pad = 32;
  const titleH = 56;
  const gap = 28;
  const root = getComputedStyle(document.documentElement);
  const bg = root.getPropertyValue('--sheet').trim() || '#ffffff';
  const ink = root.getPropertyValue('--ink').trim() || '#14211f';
  const muted = root.getPropertyValue('--ink-muted').trim() || '#56645f';
  const font = getComputedStyle(document.body).fontFamily;

  const rendered = await Promise.all(
    panels.map(async (p) => {
      const s = standaloneSvg(p.svg);
      return { ...p, ...s, img: await loadImage(s.markup) };
    }),
  );
  const width = Math.max(...rendered.map((r) => r.width)) + pad * 2;
  const height = rendered.reduce((h, r) => h + titleH + r.height + gap, pad) + 24;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  let y = pad;
  for (const r of rendered) {
    ctx.fillStyle = ink;
    ctx.font = `600 18px ${font}`;
    ctx.fillText(r.title, pad, y + 20);
    if (r.subtitle) {
      ctx.fillStyle = muted;
      ctx.font = `13px ${font}`;
      ctx.fillText(r.subtitle, pad, y + 42);
    }
    y += titleH;
    ctx.drawImage(r.img, pad, y, r.width, r.height);
    y += r.height + gap;
  }
  ctx.fillStyle = muted;
  ctx.font = `12px ${font}`;
  ctx.fillText(footer, pad, height - 18);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png'));
}
