import PDFDocument from 'pdfkit';
import type { ReportTable } from './report-tables';

const PAGE = { margin: 36 } as const;
const COLORS = { ink: '#12241d', muted: '#5b6f66', forest: '#0b3b2e', rule: '#dbe5df', header: '#f1f5f2' } as const;
const FONT_SIZE = 8.5;
const ROW_HEIGHT = 17;

export interface PdfMeta {
  storeName: string;
  title: string;
  /** e.g. "1 Dec 2026 – 7 Dec 2026" or "Snapshot". */
  scope: string;
  generatedAt: string;
}

/**
 * A plain, printable table: landscape A4, repeated column headings on every page, page numbers
 * in the footer. Uses the built-in Helvetica, which covers Western European characters only.
 */
export function renderPdf(table: ReportTable, meta: PdfMeta): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: PAGE.margin,
      bufferPages: true,
      info: { Title: `${meta.title} — ${meta.storeName}`, Author: meta.storeName, Creator: 'Stockwise' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = PAGE.margin;
    const width = doc.page.width - PAGE.margin * 2;
    const bottom = doc.page.height - PAGE.margin - 20;
    const totalWeight = table.columns.reduce((sum, column) => sum + (column.width ?? 1), 0);
    const widths = table.columns.map((column) => ((column.width ?? 1) / totalWeight) * width);

    doc.font('Helvetica-Bold').fontSize(16).fillColor(COLORS.forest).text(meta.title, left, PAGE.margin);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLORS.muted)
      .text(`${meta.storeName} · ${meta.scope} · Generated ${meta.generatedAt}`);
    let y = doc.y + 14;

    const drawHeader = () => {
      doc.rect(left, y, width, ROW_HEIGHT).fill(COLORS.header);
      doc.font('Helvetica-Bold').fontSize(FONT_SIZE - 0.5).fillColor(COLORS.forest);
      let x = left;
      table.columns.forEach((column, index) => {
        doc.text(column.header.toUpperCase(), x + 5, y + 5, {
          width: widths[index]! - 10,
          align: column.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
          characterSpacing: 0.3,
        });
        x += widths[index]!;
      });
      y += ROW_HEIGHT;
    };

    drawHeader();
    doc.font('Helvetica').fontSize(FONT_SIZE);

    if (table.rows.length === 0) {
      doc.fillColor(COLORS.muted).text(table.emptyMessage ?? 'Nothing to report for this period.', left + 5, y + 8);
    }

    for (const row of table.rows) {
      if (y + ROW_HEIGHT > bottom) {
        doc.addPage();
        y = PAGE.margin;
        drawHeader();
        doc.font('Helvetica').fontSize(FONT_SIZE);
      }
      let x = left;
      doc.fillColor(COLORS.ink);
      row.forEach((cell, index) => {
        doc.text(cell, x + 5, y + 5, {
          width: widths[index]! - 10,
          align: table.columns[index]?.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        });
        x += widths[index]!;
      });
      y += ROW_HEIGHT;
      doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).strokeColor(COLORS.rule).stroke();
    }

    if (table.totals) {
      if (y + ROW_HEIGHT > bottom) {
        doc.addPage();
        y = PAGE.margin;
      }
      let x = left;
      doc.font('Helvetica-Bold').fillColor(COLORS.forest);
      table.totals.forEach((cell, index) => {
        doc.text(cell, x + 5, y + 5, {
          width: widths[index]! - 10,
          align: table.columns[index]?.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        });
        x += widths[index]!;
      });
    }

    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text(`Page ${index + 1} of ${range.count}`, left, doc.page.height - PAGE.margin - 8, {
          width,
          align: 'right',
          lineBreak: false,
        });
    }
    doc.end();
  });
}
