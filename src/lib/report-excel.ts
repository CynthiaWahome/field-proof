import * as XLSX from 'xlsx';
import { ReportData } from './report-data';

export function generateExcel(data: ReportData): Blob {
  const wb = XLSX.utils.book_new();

  // Summary sheet
  const summaryData = [
    ['BrandTrack Weekly Report'],
    [],
    ['Project', data.projectName],
    ['Region', data.regionName],
    ['FieldWorker', data.field_workerName],
    ['Week', `${data.weekStart} — ${data.weekEnd}`],
    ['Total Entries', data.submissions.length],
    ['Total Sq Ft', data.totalSqFt],
  ];
  const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
  summaryWs['!cols'] = [{ wch: 16 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

  // FieldWorker detail sheet
  const header = ['#', 'Shop Name', 'Phone', 'Sq Ft', 'Latitude', 'Longitude', 'Date', 'Status', 'Before Photo', 'After Photo'];
  const rows = data.submissions.map((s) => [
    s.entry_number,
    s.shop_name,
    s.shop_phone || '',
    s.sq_feet,
    s.latitude || '',
    s.longitude || '',
    s.captured_at ? new Date(s.captured_at).toLocaleDateString() : '',
    s.status,
    s.before_photo_url || '',
    s.after_photo_url || '',
  ]);

  const detailWs = XLSX.utils.aoa_to_sheet([header, ...rows]);
  detailWs['!cols'] = [
    { wch: 5 }, { wch: 25 }, { wch: 15 }, { wch: 8 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 10 },
    { wch: 40 }, { wch: 40 },
  ];
  XLSX.utils.book_append_sheet(wb, detailWs, data.field_workerName.slice(0, 31));

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
