import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { zipSync, strToU8 } from 'fflate';
import type { Request, Response } from 'express';
import type { ApiRequest, SupportedLanguage } from '../../types/http.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/error-handler.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { reportsService } from './reports.service.js';
import { requestParam } from '../../utils/request-param.js';

const PDFDocument = createRequire(import.meta.url)('pdfkit');

const labels: Record<SupportedLanguage, { title: string; currency: string; side: string; amount: string; count: string; physical: string; bride: string; groom: string; gifts: string }> = {
  en: { title: 'Wedding Gift Financial Summary', currency: 'Currency', side: 'Family side', amount: 'Cash total', count: 'Gift count', physical: 'Physical gifts', bride: 'Bride', groom: 'Groom', gifts: 'Cash gifts' },
  km: { title: 'របាយការណ៍ហិរញ្ញវត្ថុអំណោយមង្គលការ', currency: 'រូបិយប័ណ្ណ', side: 'ខាងគ្រួសារ', amount: 'ចំនួនប្រាក់សរុប', count: 'ចំនួនអំណោយ', physical: 'អំណោយរូបវន្ត', bride: 'កូនក្រមុំ', groom: 'កូនកំលោះ', gifts: 'អំណោយជាសាច់ប្រាក់' },
  zh: { title: '婚礼礼金财务摘要', currency: '货币', side: '家庭方', amount: '现金总额', count: '礼物数量', physical: '实物礼物', bride: '新娘方', groom: '新郎方', gifts: '现金礼物' },
};
function rows(data: Awaited<ReturnType<typeof reportsService.summary>>, language: SupportedLanguage) {
  const t = labels[language];
  return [
    { [t.gifts]: t.bride, [t.currency]: 'USD', [t.amount]: data.cash.USD.bride.total, [t.count]: data.cash.USD.bride.count },
    { [t.gifts]: t.groom, [t.currency]: 'USD', [t.amount]: data.cash.USD.groom.total, [t.count]: data.cash.USD.groom.count },
    { [t.gifts]: t.bride, [t.currency]: 'KHR', [t.amount]: data.cash.KHR.bride.total, [t.count]: data.cash.KHR.bride.count },
    { [t.gifts]: t.groom, [t.currency]: 'KHR', [t.amount]: data.cash.KHR.groom.total, [t.count]: data.cash.KHR.groom.count },
    { [t.physical]: t.bride, [t.currency]: '', [t.amount]: '', [t.count]: data.physical.bride },
    { [t.physical]: t.groom, [t.currency]: '', [t.amount]: '', [t.count]: data.physical.groom },
  ];
}
function xml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]!));
}
function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
function createXlsx(reportRows: Record<string, string | number>[]): Buffer {
  const headers = Object.keys(reportRows[0]!);
  const xmlRows = [headers, ...reportRows.map((row) => headers.map((header) => row[header] ?? ''))].map((row, ri) => {
    const cells = row.map((value, ci) => {
      const ref = `${columnName(ci)}${ri + 1}`;
      const numericColumn = ri > 0 && (headers[ci] === labels.en.amount || headers[ci] === labels.km.amount || headers[ci] === labels.zh.amount || headers[ci] === labels.en.count || headers[ci] === labels.km.count || headers[ci] === labels.zh.count);
      if (numericColumn && value !== '' && /^\d+(?:\.\d+)?$/.test(String(value))) return `<c r="${ref}"><v>${xml(value)}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('');
    return `<row r="${ri + 1}">${cells}</row>`;
  }).join('');
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Financial summary" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`),
  };
  return Buffer.from(zipSync(files, { level: 6 }));
}
const lang = (req: Request): SupportedLanguage => (req as ApiRequest).context?.language ?? 'en';

export const reportsController = {
  summary: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding financial summary', await reportsService.summary(requestParam(req,'weddingId'), (req as ApiRequest).user!))),
  export: asyncHandler(async (req: Request, res: Response) => {
    const language = lang(req); const data = await reportsService.summary(requestParam(req,'weddingId'), (req as ApiRequest).user!); const reportRows = rows(data, language); const format = req.query.format;
    if (format === 'xlsx') {
      const buffer = createXlsx(reportRows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', 'attachment; filename="wedding-financial-summary.xlsx"'); res.send(buffer); return;
    }
    if (format === 'pdf') {
      if (!env.REPORT_FONT_PATH || !existsSync(env.REPORT_FONT_PATH)) throw new AppError(503, 'A Unicode report font must be configured for PDF export');
      const doc = new PDFDocument({ size: 'A4', margin: 48 }); const chunks: Buffer[] = [];
      const pdf = new Promise<Buffer>((resolve, reject) => { doc.on('data', (chunk: Buffer) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
      doc.font(env.REPORT_FONT_PATH).fontSize(18).text(labels[language].title).moveDown();
      for (const row of reportRows) doc.fontSize(11).text(Object.entries(row).map(([key, value]) => `${key}: ${value}`).join('  |  ')).moveDown(0.5);
      doc.end(); const buffer = await pdf;
      res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'attachment; filename="wedding-financial-summary.pdf"'); res.send(buffer); return;
    }
    throw new AppError(400, 'format must be xlsx or pdf');
  }),
  print: asyncHandler(async (req: Request, res: Response) => {
    const language = lang(req); const data = await reportsService.summary(requestParam(req,'weddingId'), (req as ApiRequest).user!); const reportRows = rows(data, language);
    const escape = (value: unknown) => String(value).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]!));
    const headers = Object.keys(reportRows[0]!);
    res.type('html').send(`<!doctype html><html lang="${language}"><meta charset="utf-8"><title>${escape(labels[language].title)}</title><style>body{font:16px sans-serif;margin:2rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:.5rem;text-align:left}@media print{button{display:none}}</style><h1>${escape(labels[language].title)}</h1><button onclick="window.print()">Print</button><table><thead><tr>${headers.map((x) => `<th>${escape(x)}</th>`).join('')}</tr></thead><tbody>${reportRows.map((row) => `<tr>${headers.map((x) => `<td>${escape(row[x] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></html>`);
  }),
};
