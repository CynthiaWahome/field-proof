import PptxGenJS from 'pptxgenjs';
import { ReportData, imageUrlToBase64 } from './report-data';
import { PHOTO_MAX_W, PHOTO_MAX_H } from './constants';

export async function generatePPTX(data: ReportData): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'BrandTrack';
  pptx.title = `Weekly Report — ${data.field_workerName} — ${data.weekStart}`;

  // Title slide
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: 'C0392B' };
  titleSlide.addText('BrandTrack Weekly Report', {
    x: 0.5, y: 1.5, w: 9, h: 1,
    fontSize: 32, color: 'FFFFFF', bold: true, fontFace: 'Arial',
  });
  titleSlide.addText(
    `${data.projectName} — ${data.regionName}\n${data.field_workerName}\nWeek: ${data.weekStart} to ${data.weekEnd}\n${data.submissions.length} entries · ${data.totalSqFt.toLocaleString()} sq ft`,
    {
      x: 0.5, y: 3, w: 9, h: 2,
      fontSize: 16, color: 'FFFFFF', fontFace: 'Arial', lineSpacing: 24,
    }
  );

  // Photo slides — 10 before/after pairs per slide (5 rows × 2 columns)
  const PAIRS_PER_SLIDE = 10;
  const ROWS = 5;
  const COLS = 2; // 2 pairs per row

  for (let slideStart = 0; slideStart < data.submissions.length; slideStart += PAIRS_PER_SLIDE) {
    const slide = pptx.addSlide();
    slide.addText(`${data.field_workerName} — ${data.regionName}`, {
      x: 0.2, y: 0.05, w: 9, h: 0.35,
      fontSize: 10, color: '666666', fontFace: 'Arial',
    });

    const chunk = data.submissions.slice(slideStart, slideStart + PAIRS_PER_SLIDE);
    const startY = 0.4;
    const rowH = 0.95;
    const pairW = 4.6;
    const photoW = 1.4;
    const photoH = 0.8;
    const gap = 0.1;

    for (let idx = 0; idx < chunk.length; idx++) {
      const sub = chunk[idx];
      const row = Math.floor(idx / COLS);
      const col = idx % COLS;

      const x = 0.2 + col * (pairW + 0.3);
      const y = startY + row * rowH;

      // Entry label
      slide.addText(`#${sub.entry_number} ${sub.shop_name} (${sub.sq_feet} sqft)`, {
        x, y, w: pairW, h: 0.18,
        fontSize: 7, color: '333333', fontFace: 'Arial', bold: true,
      });

      const photoY = y + 0.15;

      // Before photo
      if (sub.before_photo_url) {
        const b64 = await imageUrlToBase64(sub.before_photo_url);
        if (b64) {
          try {
            slide.addImage({ data: b64, x, y: photoY, w: photoW, h: photoH });
          } catch { /* skip */ }
        }
      }
      slide.addText('BEFORE', {
        x, y: photoY + photoH, w: photoW, h: 0.12,
        fontSize: 5, color: '999999', fontFace: 'Arial', align: 'center',
      });

      // After photo
      if (sub.after_photo_url) {
        const b64 = await imageUrlToBase64(sub.after_photo_url);
        if (b64) {
          try {
            slide.addImage({ data: b64, x: x + photoW + gap, y: photoY, w: photoW, h: photoH });
          } catch { /* skip */ }
        }
      }
      slide.addText('AFTER', {
        x: x + photoW + gap, y: photoY + photoH, w: photoW, h: 0.12,
        fontSize: 5, color: '999999', fontFace: 'Arial', align: 'center',
      });
    }

    // Page number
    slide.addText(`${Math.floor(slideStart / PAIRS_PER_SLIDE) + 1}`, {
      x: 9, y: 5.1, w: 0.5, h: 0.25,
      fontSize: 8, color: 'AAAAAA', align: 'right',
    });
  }

  return (await pptx.write({ outputType: 'blob' })) as Blob;
}
