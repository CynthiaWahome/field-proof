import PptxGenJS from 'pptxgenjs';
import { RETRY_DELAY_MS } from './constants';
import { logger } from '@/lib/logger';

interface PhotoSubmission {
  entry_number: number;
  shop_name: string;
  before_photo_url: string | null;
  after_photo_url: string | null;
}

async function fetchImageAsBase64(url: string, retries = 2): Promise<string | null> {
  let lastError = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const fetchUrl = url + (url.includes('?') ? '&' : '?') + `cb=${Date.now()}`;
      const res = await fetch(fetchUrl, { mode: 'cors' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      lastError = err;
      if (i < retries) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  logger.error('report.image_fetch_failed', { format: 'pptx', retries, error: lastError });
  return null;
}

/**
 * Generate a PPTX with before/after photo pairs.
 * Layout: 2 rows × 4 columns of pairs per slide.
 * Photos use cover sizing (zoom/crop) — never stretched or distorted.
 */
export async function generatePhotoPptx(
  submissions: PhotoSubmission[],
  field_workerName: string,
  weekLabel: string
): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 inches

  const withPhotos = submissions.filter((s) => s.before_photo_url || s.after_photo_url);

  if (withPhotos.length === 0) {
    const slide = pptx.addSlide();
    slide.background = { color: '1a1a2e' };
    slide.addText('No Photos Available', {
      x: 0, y: 2.5, w: '100%', h: 1.5,
      fontSize: 28, color: 'FFFFFF', align: 'center', bold: true,
    });
    const blob = await pptx.write({ outputType: 'blob' }) as Blob;
    return blob;
  }

  // Layout: 4 pairs per row, 2 rows per slide
  const PAIRS_PER_ROW = 4;
  const ROWS_PER_SLIDE = 2;
  const PAIRS_PER_SLIDE = PAIRS_PER_ROW * ROWS_PER_SLIDE;

  const slideW = 13.33;
  const margin = 0.25;
  const headerH = 0.7;
  const usableW = slideW - margin * 2;
  const gapBetweenPairs = 0.15;
  const pairW = (usableW - gapBetweenPairs * (PAIRS_PER_ROW - 1)) / PAIRS_PER_ROW;
  const imgGap = 0.08; // gap between before/after within a pair
  const imgW = (pairW - imgGap) / 2;
  const usableH = 7.5 - headerH - margin;
  const rowGap = 0.15;
  const rowH = (usableH - rowGap) / ROWS_PER_SLIDE;
  const labelH = 0.3;
  const imgH = rowH - labelH - 0.2; // leave space for label + before/after text
  const subLabelH = 0.2;

  // Pre-fetch all images
  const imageCache = new Map<string, string | null>();
  const urlsToFetch = new Set<string>();
  withPhotos.forEach((s) => {
    if (s.before_photo_url) urlsToFetch.add(s.before_photo_url);
    if (s.after_photo_url) urlsToFetch.add(s.after_photo_url);
  });

  await Promise.all(
    Array.from(urlsToFetch).map(async (url) => {
      const b64 = await fetchImageAsBase64(url);
      imageCache.set(url, b64);
    })
  );

  for (let slideIdx = 0; slideIdx < Math.ceil(withPhotos.length / PAIRS_PER_SLIDE); slideIdx++) {
    const slide = pptx.addSlide();
    slide.background = { color: '0f172a' };

    const pageNum = slideIdx + 1;
    const totalPages = Math.ceil(withPhotos.length / PAIRS_PER_SLIDE);
    slide.addText(
      `${field_workerName} — ${weekLabel}  (${pageNum}/${totalPages})`,
      {
        x: margin, y: 0.12, w: usableW, h: 0.4,
        fontSize: 13, color: '94a3b8', align: 'left', fontFace: 'Arial',
      }
    );

    const startIdx = slideIdx * PAIRS_PER_SLIDE;
    const pageItems = withPhotos.slice(startIdx, startIdx + PAIRS_PER_SLIDE);

    pageItems.forEach((sub, i) => {
      const row = Math.floor(i / PAIRS_PER_ROW);
      const col = i % PAIRS_PER_ROW;

      const pairX = margin + col * (pairW + gapBetweenPairs);
      const pairY = headerH + row * (rowH + rowGap);

      // Outlet number + name label
      slide.addText(`${sub.entry_number}. ${sub.shop_name}`, {
        x: pairX, y: pairY, w: pairW, h: labelH,
        fontSize: 9, color: 'e2e8f0', align: 'center',
        fontFace: 'Arial', bold: true, valign: 'middle',
      });

      const photoY = pairY + labelH;

      // Before photo — use sizing cover to crop/zoom without distortion
      if (sub.before_photo_url) {
        const b64 = imageCache.get(sub.before_photo_url);
        if (b64) {
          slide.addImage({
            data: b64,
            x: pairX,
            y: photoY,
            w: imgW,
            h: imgH,
            sizing: { type: 'cover', w: imgW, h: imgH },
          });
        }
        slide.addText('Before', {
          x: pairX, y: photoY + imgH, w: imgW, h: subLabelH,
          fontSize: 7, color: '64748b', align: 'center', fontFace: 'Arial',
        });
      }

      // After photo — same cover sizing
      if (sub.after_photo_url) {
        const b64 = imageCache.get(sub.after_photo_url);
        if (b64) {
          slide.addImage({
            data: b64,
            x: pairX + imgW + imgGap,
            y: photoY,
            w: imgW,
            h: imgH,
            sizing: { type: 'cover', w: imgW, h: imgH },
          });
        }
        slide.addText('After', {
          x: pairX + imgW + imgGap, y: photoY + imgH, w: imgW, h: subLabelH,
          fontSize: 7, color: '64748b', align: 'center', fontFace: 'Arial',
        });
      }
    });
  }

  const blob = await pptx.write({ outputType: 'blob' }) as Blob;
  return blob;
}
