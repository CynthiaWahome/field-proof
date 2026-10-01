import { ReportData } from './report-data';

/**
 * A worksheet name Excel and ExcelJS will both accept.
 *
 * Worth the care because every rule here is triggered by an ordinary person's
 * name, and breaking any of them throws and takes the whole export with it --
 * one unusual worker would mean nobody gets a report.
 *
 * The rules, and what sets each off:
 *   - 31 characters maximum                     a long full name
 *   - no : \ / ? * [ ]                          "Anne-Marie O'Brien / Ops"
 *   - cannot start or end with an apostrophe    "'Shola", "Kamau'"
 *   - cannot be "History", in any case          an actual surname
 *   - must not duplicate an existing sheet      a worker called "Summary"
 *
 * Comparison is case-insensitive because Excel's own uniqueness check is.
 */
function safeSheetName(raw: string, taken: string[]): string {
  const reserved = new Set(['history', ...taken.map((n) => n.toLowerCase())]);

  let name = (raw || '')
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    // After truncating, not before -- the cut can expose an apostrophe that
    // was safely mid-string.
    .replace(/^'+|'+$/g, '')
    .trim();

  if (!name || reserved.has(name.toLowerCase())) {
    name = 'Detail';
  }
  return name;
}

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Weekly report as a workbook.
 *
 * ExcelJS rather than `xlsx` (SheetJS): the published `xlsx` package carries an
 * unfixed prototype-pollution advisory (GHSA-4r6h-8v6p-xvw6) and a ReDoS one
 * (GHSA-5pgg-2g8v-p4x9), with no patched version available. It is a runtime
 * dependency here, so it shipped to every user.
 *
 * ExcelJS is imported dynamically. It is roughly a megabyte, and only the
 * dashboard's Excel export needs it -- a static import puts that in the main
 * bundle for every field worker who will never open this screen, on a phone, on
 * metered data.
 */
export async function generateExcel(data: ReportData): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();

  wb.creator = 'FieldProof';
  wb.created = new Date();

  // ---- Summary sheet ----
  const summary = wb.addWorksheet('Summary');
  summary.columns = [{ width: 16 }, { width: 30 }];
  summary.addRows([
    ['FieldProof Weekly Report'],
    [],
    ['Project', data.projectName],
    ['Region', data.regionName],
    ['FieldWorker', data.field_workerName],
    ['Week', `${data.weekStart} — ${data.weekEnd}`],
    ['Total Entries', data.submissions.length],
    ['Total Sq Ft', data.totalSqFt],
  ]);
  summary.getRow(1).font = { bold: true, size: 14 };

  // ---- Detail sheet ----
  const detail = wb.addWorksheet(safeSheetName(data.field_workerName, ['Summary']));

  detail.columns = [
    { header: '#', width: 5 },
    { header: 'Shop Name', width: 25 },
    { header: 'Phone', width: 15 },
    { header: 'Sq Ft', width: 8 },
    { header: 'Latitude', width: 12 },
    { header: 'Longitude', width: 12 },
    { header: 'Date', width: 12 },
    { header: 'Status', width: 10 },
    { header: 'Before Photo', width: 40 },
    { header: 'After Photo', width: 40 },
  ];
  detail.getRow(1).font = { bold: true };

  for (const s of data.submissions) {
    detail.addRow([
      s.entry_number,
      s.shop_name,
      s.shop_phone || '',
      s.sq_feet,
      s.latitude ?? '',
      s.longitude ?? '',
      s.captured_at ? new Date(s.captured_at).toLocaleDateString() : '',
      s.status,
      s.before_photo_url || '',
      s.after_photo_url || '',
    ]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: XLSX_MIME });
}
