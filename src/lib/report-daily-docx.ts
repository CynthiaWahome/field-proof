import {
  Document,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  Packer,
  VerticalAlign,
  Footer,
  PageBreak,
} from 'docx';

export interface DailySubmission {
  entry_number: number;
  shop_name: string;
  shop_phone: string | null;
  length_ft: number | null;
  height_ft: number | null;
  sq_feet: number;
  latitude: number | null;
  longitude: number | null;
  before_photo_url: string | null;
  after_photo_url: string | null;
}

type DocxImageType = 'jpg' | 'png' | 'gif' | 'bmp';

async function fetchImageAsset(url: string, retries = 2): Promise<{ buf: ArrayBuffer; mimeType: string; type: DocxImageType } | null> {
  let lastError = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const fetchUrl = url + (url.includes('?') ? '&' : '?') + `cb=${Date.now()}`;
      const res = await fetch(fetchUrl, { mode: 'cors' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const mimeType = res.headers.get('content-type')?.toLowerCase() || '';
      const buf = await res.arrayBuffer();
      const type = detectDocxImageType(buf, mimeType, url);
      return { buf, mimeType, type };
    } catch (err) {
      lastError = err;
      if (i < retries) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  // The URL is deliberately not logged: it is a signed storage link, and a
  // signed link in a log is a credential in a log.
  logger.error('report.image_fetch_failed', { format: 'docx', retries, error: lastError });
  return null;
}

function detectDocxImageType(buf: ArrayBuffer, mimeType: string, url: string): DocxImageType {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif';
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'bmp';
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('gif')) return 'gif';
  if (mimeType.includes('bmp')) return 'bmp';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.includes('.png')) return 'png';
  if (lowerUrl.includes('.gif')) return 'gif';
  if (lowerUrl.includes('.bmp')) return 'bmp';
  return 'jpg';
}

async function getImageDimensions(
  buf: ArrayBuffer,
  mimeType = 'image/jpeg'
): Promise<{ width: number; height: number } | null> {
  try {
    const blob = new Blob([buf], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    return await new Promise<{ width: number; height: number } | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
        URL.revokeObjectURL(objectUrl);
      };
      img.onerror = () => {
        resolve(null);
        URL.revokeObjectURL(objectUrl);
      };
      img.src = objectUrl;
    });
  } catch {
    return null;
  }
}

function fitImage(naturalW: number, naturalH: number, maxW: number, maxH: number): { width: number; height: number } {
  const ratio = Math.min(maxW / naturalW, maxH / naturalH, 1);
  const w = Math.max(1, Math.round(naturalW * ratio));
  const h = Math.max(1, Math.round(naturalH * ratio));
  return {
    width: w,
    height: h,
  };
}

const BORDER = {
  style: BorderStyle.SINGLE,
  size: 8,
  color: '000000',
};

const ALL_BORDERS = {
  top: BORDER,
  bottom: BORDER,
  left: BORDER,
  right: BORDER,
};

import { PHOTO_MAX_W, PHOTO_MAX_H, RETRY_DELAY_MS } from './constants';
import { logger } from '@/lib/logger';

export async function generateDailyDocx(
  submissions: DailySubmission[],
  _area: string,
  field_workerName: string,
  dateLabel: string
): Promise<Blob> {
  const imageCache = new Map<string, { buf: ArrayBuffer; dims: { width: number; height: number }; type: DocxImageType }>();
  const urls = new Set<string>();

  submissions.forEach((s) => {
    if (s.before_photo_url) urls.add(s.before_photo_url);
    if (s.after_photo_url) urls.add(s.after_photo_url);
  });

  await Promise.all(
    Array.from(urls).map(async (url) => {
      const asset = await fetchImageAsset(url);
      if (!asset) return;
      const dims = await getImageDimensions(asset.buf, asset.mimeType || 'image/jpeg');
      if (!dims) return;
      imageCache.set(url, { buf: asset.buf, dims, type: asset.type });
    })
  );

  const children: (Paragraph | Table)[] = [];

  const BORDER_NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  
  // Document Title Header (Matching PDF)
  children.push(
    new Paragraph({
      children: [new TextRun({ text: 'DAILY BRANDING REPORT', bold: true, size: 32, font: 'Arial' })],
      spacing: { after: 150 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [5000, 5000],
      borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE, insideHorizontal: BORDER_NONE, insideVertical: BORDER_NONE },
      rows: [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: field_workerName, bold: true, size: 20, font: 'Arial' })] })] }),
            new TableCell({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: dateLabel, bold: true, size: 20, font: 'Arial' })] })] })
          ]
        }),
        new TableRow({
          children: [
            new TableCell({ 
              children: [new Paragraph({ children: [new TextRun({ text: `Total Sq Ft: ${submissions.reduce((sum, s) => sum + Number(s.sq_feet || 0), 0).toLocaleString()}`, bold: true, size: 18, font: 'Arial' })] })], 
              margins: { top: 100 } 
            }),
            new TableCell({ 
              children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: _area, bold: true, size: 18, font: 'Arial' })] })], 
              margins: { top: 100 } 
            })
          ]
        })
      ]
    }),
    new Paragraph({ spacing: { after: 300 } })
  );

  for (let i = 0; i < submissions.length; i++) {
    const s = submissions[i];
    const phone = s.shop_phone || '—';
    const sqFt = s.length_ft && s.height_ft ? `${s.length_ft} by ${s.height_ft}` : `${Math.round(Number(s.sq_feet || 0))}`;

    const coordsStr = s.latitude !== null && s.longitude !== null ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}` : '';
    const locName = _area || '—';

    const before = s.before_photo_url ? imageCache.get(s.before_photo_url) : null;
    const after = s.after_photo_url ? imageCache.get(s.after_photo_url) : null;

    const beforeFit = before ? fitImage(before.dims.width, before.dims.height, PHOTO_MAX_W, PHOTO_MAX_H) : null;
    const afterFit = after ? fitImage(after.dims.width, after.dims.height, PHOTO_MAX_W, PHOTO_MAX_H) : null;

    const beforeImage = before && beforeFit
      ? new ImageRun({ data: before.buf, type: before.type, transformation: { width: beforeFit.width, height: beforeFit.height } })
      : null;

    const afterImage = after && afterFit
      ? new ImageRun({ data: after.buf, type: after.type, transformation: { width: afterFit.width, height: afterFit.height } })
      : null;

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        columnWidths: [5000, 5000],
        borders: {
          top: BORDER, bottom: BORDER, left: BORDER, right: BORDER,
          insideHorizontal: BORDER_NONE, insideVertical: BORDER_NONE,
        },
        margins: { top: 150, bottom: 150, left: 150, right: 150 },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 2,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: `${s.entry_number}. ${s.shop_name}`, bold: true, size: 22, font: 'Arial' })],
                    spacing: { after: 120 },
                  }),
                ]
              })
            ]
          }),
          new TableRow({
            children: [
              new TableCell({
                children: [
                  new Paragraph({ children: [new TextRun({ text: 'Phone: ', bold: true, size: 20, font: 'Arial' }), new TextRun({ text: phone, size: 20, font: 'Arial' })], spacing: { after: 80 } })
                ]
              }),
              new TableCell({
                children: [
                  new Paragraph({ children: [new TextRun({ text: 'Location: ', bold: true, size: 20, font: 'Arial' }), new TextRun({ text: locName, size: 20, font: 'Arial' })], spacing: { after: 80 } })
                ]
              })
            ]
          }),
          new TableRow({
            children: [
              new TableCell({
                children: [
                  new Paragraph({ children: [new TextRun({ text: 'Sq Ft: ', bold: true, size: 20, font: 'Arial' }), new TextRun({ text: sqFt, size: 20, font: 'Arial' })], spacing: { after: 150 } })
                ]
              }),
              new TableCell({
                children: [
                  new Paragraph({ children: [new TextRun({ text: coordsStr ? 'Co-ords: ' : '', bold: true, size: 20, font: 'Arial' }), new TextRun({ text: coordsStr, size: 20, font: 'Arial' })], spacing: { after: 150 } })
                ]
              })
            ]
          }),
          new TableRow({
            children: [
              new TableCell({
                borders: { top: BORDER, left: BORDER, right: BORDER, bottom: BORDER },
                margins: { top: 100, bottom: 100, left: 100, right: 100 },
                children: [
                  beforeImage ? new Paragraph({ children: [beforeImage], alignment: AlignmentType.CENTER }) : new Paragraph({ children: [new TextRun({ text: 'before photo placeholder', italics: true, color: '777777', size: 20 })], alignment: AlignmentType.CENTER })
                ]
              }),
              new TableCell({
                borders: { top: BORDER, left: BORDER, right: BORDER, bottom: BORDER },
                margins: { top: 100, bottom: 100, left: 100, right: 100 },
                children: [
                  afterImage ? new Paragraph({ children: [afterImage], alignment: AlignmentType.CENTER }) : new Paragraph({ children: [new TextRun({ text: 'after photo placeholder', italics: true, color: '777777', size: 20 })], alignment: AlignmentType.CENTER })
                ]
              })
            ]
          })
        ]
      })
    );

    // Enforce 3 items per page. If it's the 3rd, 6th, 9th item, insert a page break
    // UNLESS it's the very last item in the report.
    if ((i + 1) % 3 === 0 && i !== submissions.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    } else if (i !== submissions.length - 1) {
      children.push(new Paragraph({ spacing: { after: 250 } }));
    }
  }

  const now = new Date();
  const footerText = `Generated on ${now.toLocaleDateString('en-GB')}, ${now.toLocaleTimeString('en-GB')} via FieldProof`;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,    // 0.5 inch
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: footerText,
                    size: 16, // 8pt
                    color: '999999',
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
        },
        children: children,
      },
    ],
  });

  return Packer.toBlob(doc);
}
