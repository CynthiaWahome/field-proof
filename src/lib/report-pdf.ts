import jsPDF from 'jspdf';
import 'jspdf-autotable';
import type { UserOptions } from 'jspdf-autotable';
import { ReportData, imageUrlToBase64 } from './report-data';
import { PHOTO_MAX_W, PHOTO_MAX_H } from './constants';

declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: UserOptions) => void;
    lastAutoTable: { finalY: number };
  }
}

export async function generatePDF(data: ReportData): Promise<Blob> {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 15;

  // Header
  doc.setFontSize(18);
  doc.setTextColor(192, 57, 43); // primary red
  doc.text('BrandTrack Weekly Report', margin, y);
  y += 10;

  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  doc.text(`Project: ${data.projectName}`, margin, y);
  doc.text(`Week: ${data.weekStart} — ${data.weekEnd}`, pageW / 2, y);
  y += 6;
  doc.text(`Region: ${data.regionName}`, margin, y);
  doc.text(`FieldWorker: ${data.field_workerName}`, pageW / 2, y);
  y += 6;
  doc.text(`Total Sq Ft: ${data.totalSqFt.toLocaleString()}`, margin, y);
  doc.text(`Entries: ${data.submissions.length}`, pageW / 2, y);
  y += 4;

  // Divider
  doc.setDrawColor(192, 57, 43);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // Outlet details table
  doc.autoTable({
    startY: y,
    head: [['#', 'Outlet Name', 'Phone', 'Sq Ft', 'Date', 'Status']],
    body: data.submissions.map((s) => [
      s.entry_number,
      s.shop_name,
      s.shop_phone || '—',
      s.sq_feet,
      s.captured_at ? new Date(s.captured_at).toLocaleDateString() : '—',
      s.status,
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [192, 57, 43], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 248, 248] },
    margin: { left: margin, right: margin },
  });

  y = doc.lastAutoTable.finalY + 10;

  // Photo pairs — 2 per row
  const photoW = (pageW - margin * 2 - 6) / 2; // two columns with 6mm gap
  const photoH = photoW * 0.6;
  const labelH = 5;

  for (let i = 0; i < data.submissions.length; i += 2) {
    // Check page space
    if (y + photoH + labelH + 20 > doc.internal.pageSize.getHeight() - 15) {
      doc.addPage();
      y = 15;
    }

    for (let col = 0; col < 2; col++) {
      const sub = data.submissions[i + col];
      if (!sub) break;

      const x = margin + col * (photoW + 6);

      // Entry label
      doc.setFontSize(8);
      doc.setTextColor(50, 50, 50);
      doc.text(`#${sub.entry_number} — ${sub.shop_name}`, x, y);

      const photoY = y + 3;
      const halfW = (photoW - 2) / 2;

      // Before photo
      if (sub.before_photo_url) {
        const b64 = await imageUrlToBase64(sub.before_photo_url);
        if (b64) {
          try {
            doc.addImage(b64, 'JPEG', x, photoY, halfW, photoH);
          } catch { /* skip broken images */ }
        }
      }
      doc.setFontSize(6);
      doc.setTextColor(120, 120, 120);
      doc.text('BEFORE', x, photoY + photoH + 3);

      // After photo
      if (sub.after_photo_url) {
        const b64 = await imageUrlToBase64(sub.after_photo_url);
        if (b64) {
          try {
            doc.addImage(b64, 'JPEG', x + halfW + 2, photoY, halfW, photoH);
          } catch { /* skip broken images */ }
        }
      }
      doc.text('AFTER', x + halfW + 2, photoY + photoH + 3);
    }

    y += photoH + labelH + 12;
  }

  // Footer on last page
  const totalPages = doc.internal.pages.length - 1;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${p} of ${totalPages} — Generated ${new Date().toLocaleString()}`,
      margin,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  return doc.output('blob');
}
