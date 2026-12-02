import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getReceiptPerkaraLines } from '@/lib/receipt-text';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_PADDING_X = 40;
const PAGE_PADDING_Y = 30;
const CUT_DIVIDER_HEIGHT = 18;
const SECTION_GAP = 8;
const SECTION_HEIGHT = (PAGE_HEIGHT - PAGE_PADDING_Y * 2 - CUT_DIVIDER_HEIGHT - SECTION_GAP * 2) / 2;

const formatDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB');
};

const formatAmount = (value: number) => value.toFixed(2);

export type DraftDocument = {
  id: string;
  noResit: string;
  noSeriSebatHarga: string;
  namaPenerima: string;
  namaKolejVokasional: string;
  tajuk: string;
  perkara: string;
  kuantiti: number;
  hargaSeunit: number;
  hargaPostage: number;
  tarikh: Date;
};

type SectionOptions = {
  label: 'INVOIS' | 'SEBUT HARGA';
  noSiri: string;
  heading: string;
  draft: DraftDocument;
  yTop: number;
  sectionHeight: number;
};

const drawSection = (
  page: ReturnType<PDFDocument['addPage']>,
  regularFont: Awaited<ReturnType<PDFDocument['embedFont']>>,
  boldFont: Awaited<ReturnType<PDFDocument['embedFont']>>,
  options: SectionOptions
) => {
  const { label, noSiri, heading, draft, yTop, sectionHeight } = options;
  const x = PAGE_PADDING_X;
  const width = PAGE_WIDTH - PAGE_PADDING_X * 2;
  const total = draft.kuantiti * draft.hargaSeunit + draft.hargaPostage;
  const lineColor = rgb(0, 0, 0);

  const drawText = (
    text: string,
    xPos: number,
    yPos: number,
    size: number,
    font = regularFont,
    opts?: { align?: 'left' | 'center' | 'right'; maxWidth?: number }
  ) => {
    const safeText = text || '';
    let drawX = xPos;
    const textWidth = font.widthOfTextAtSize(safeText, size);
    if (opts?.align === 'right') {
      drawX = xPos - textWidth;
    } else if (opts?.align === 'center' && opts.maxWidth) {
      drawX = xPos + (opts.maxWidth - textWidth) / 2;
    }

    page.drawText(safeText, {
      x: drawX,
      y: yPos,
      size,
      font,
      color: lineColor,
      maxWidth: opts?.maxWidth,
      lineHeight: size + 1,
    });
  };

  const getFittedFontSize = (text: string, fontSize: number, maxWidth: number, minFontSize = 5.2) => {
    const safeText = text || '';
    if (!safeText) {
      return fontSize;
    }

    const textWidth = regularFont.widthOfTextAtSize(safeText, fontSize);
    if (textWidth <= maxWidth) {
      return fontSize;
    }

    const scaledFontSize = (fontSize * maxWidth) / textWidth;
    return Math.max(minFontSize, Math.min(fontSize, scaledFontSize));
  };

  const toUpper = (value: string, fallback: string) => {
    const trimmed = value.trim();
    return (trimmed || fallback).toUpperCase();
  };

  const companyX = x;
  const companyTop = yTop - 6;
  drawText('IZOTECH ENTERPRISE', companyX, companyTop - 10, 11, boldFont);
  const companyLines = ['LOT 800 & 801', "JLN TENGKU MOHD MA'ASUM", '15150 KOTA BHARU', 'KELANTAN.'];
  companyLines.forEach((line, index) => {
    drawText(line, companyX, companyTop - 22 - index * 9, 6.5, boldFont);
  });

  const metaRight = x + width;
  const metaTop = yTop - 8;
  drawText(label, metaRight - 92, metaTop - 10, 10, boldFont);
  drawText('NO', metaRight - 116, metaTop - 24, 7, boldFont);
  drawText(noSiri || '0000', metaRight, metaTop - 24, 7, boldFont, { align: 'right' });
  drawText('Tarikh', metaRight - 116, metaTop - 35, 7, boldFont);
  drawText(formatDate(draft.tarikh.toISOString()), metaRight, metaTop - 35, 7, boldFont, { align: 'right' });

  const recipientTop = yTop - 76;
  drawText(toUpper(draft.namaPenerima, 'NAMA PENERIMA'), x, recipientTop, 7.5, boldFont);
  drawText(toUpper(draft.namaKolejVokasional, 'KOLEJ VOKASIONAL'), x, recipientTop - 10, 7.5, boldFont);

  const headingTop = recipientTop - 28;
  drawText(toUpper(heading, 'TAJUK DOKUMEN'), x, headingTop, 7, boldFont, { maxWidth: width - 120 });

  const tableTop = headingTop - 14;
  const tableHeight = 112;
  const col1 = 250;
  const col2 = 60;
  const col3 = 82;
  const col4 = width - col1 - col2 - col3;
  const rowHeader = 12;
  const rowItem = 62;
  const rowPostage = 26;
  const rowTotal = tableHeight - rowHeader - rowItem - rowPostage;
  const totalRowTop = tableTop - rowHeader - rowItem - rowPostage;

  page.drawRectangle({ x, y: tableTop - tableHeight, width, height: tableHeight, borderWidth: 1, borderColor: lineColor });
  page.drawLine({ start: { x: x + col1, y: tableTop }, end: { x: x + col1, y: totalRowTop }, thickness: 1, color: lineColor });
  page.drawLine({ start: { x: x + col1 + col2, y: tableTop }, end: { x: x + col1 + col2, y: totalRowTop }, thickness: 1, color: lineColor });
  page.drawLine({ start: { x: x + col1 + col2 + col3, y: tableTop }, end: { x: x + col1 + col2 + col3, y: tableTop - tableHeight }, thickness: 1, color: lineColor });
  page.drawLine({ start: { x, y: tableTop - rowHeader }, end: { x: x + width, y: tableTop - rowHeader }, thickness: 1, color: lineColor });
  page.drawLine({ start: { x, y: tableTop - rowHeader - rowItem }, end: { x: x + width, y: tableTop - rowHeader - rowItem }, thickness: 1, color: lineColor });
  page.drawLine({ start: { x, y: tableTop - rowHeader - rowItem - rowPostage }, end: { x: x + width, y: tableTop - rowHeader - rowItem - rowPostage }, thickness: 1, color: lineColor });

  drawText('PERKARA', x, tableTop - 8.5, 6.5, boldFont, { align: 'center', maxWidth: col1 });
  drawText('UNIT', x + col1, tableTop - 8.5, 6.5, boldFont, { align: 'center', maxWidth: col2 });
  drawText('HARGA SEUNIT', x + col1 + col2, tableTop - 8.5, 6.5, boldFont, { align: 'center', maxWidth: col3 });
  drawText('JUMLAH (RM)', x + col1 + col2 + col3, tableTop - 8.5, 6.5, boldFont, { align: 'center', maxWidth: col4 });

  const itemLines = getReceiptPerkaraLines(draft.perkara, 'PERKARA RESIT');
  itemLines.forEach((line, index) => {
    const lineFontSize = getFittedFontSize(line, 6.4, col1 - 4);
    drawText(line, x + 2, tableTop - rowHeader - 14 - index * 9, lineFontSize, regularFont, { maxWidth: col1 - 4 });
  });
  drawText(String(draft.kuantiti || 0), x + col1, tableTop - rowHeader - 20, 7, regularFont, { align: 'center', maxWidth: col2 });
  drawText(formatAmount(draft.hargaSeunit), x + col1 + col2, tableTop - rowHeader - 20, 7, regularFont, { align: 'center', maxWidth: col3 });
  drawText(formatAmount(draft.kuantiti * draft.hargaSeunit), x + width - 4, tableTop - rowHeader - 20, 7, regularFont, { align: 'right' });

  drawText('Bayaran Pos', x + 2, tableTop - rowHeader - rowItem - 15, 6.6, regularFont);
  drawText(formatAmount(draft.hargaPostage), x + width - 4, tableTop - rowHeader - rowItem - 15, 7, regularFont, { align: 'right' });

  drawText('GRAND TOTAL', x + width - col4 - 8, tableTop - tableHeight + 4, 6.5, boldFont, { align: 'right' });
  drawText(formatAmount(total), x + width - 4, tableTop - tableHeight + 4, 7, boldFont, { align: 'right' });

  const notesBase = yTop - sectionHeight + 18;
  drawText('Notes :', x, notesBase + 10, 6.5, boldFont);
  drawText('1. All cheque should be crossed and made payable to IZOTECH ENTERPRISE (AFFIN BANK: 105180075782)', x, notesBase, 5.7, regularFont, { maxWidth: width });
};

export const createDraftPdfBuffer = async (draft: DraftDocument, invoiceOnly = false) => {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const topY = PAGE_HEIGHT - PAGE_PADDING_Y;
  drawSection(page, regularFont, boldFont, {
    label: 'INVOIS',
    noSiri: draft.noResit,
    heading: draft.perkara || draft.tajuk,
    draft,
    yTop: topY,
    sectionHeight: SECTION_HEIGHT,
  });

  if (invoiceOnly) return Buffer.from(await pdfDoc.save());

  const dividerCenterY = PAGE_PADDING_Y + SECTION_HEIGHT + SECTION_GAP + CUT_DIVIDER_HEIGHT / 2;
  page.drawLine({
    start: { x: PAGE_PADDING_X, y: dividerCenterY },
    end: { x: PAGE_WIDTH - PAGE_PADDING_X, y: dividerCenterY },
    thickness: 1,
    color: rgb(0.55, 0.55, 0.55),
    dashArray: [4, 3],
  });
  page.drawRectangle({ x: PAGE_WIDTH / 2 - 24, y: dividerCenterY - 7, width: 48, height: 14, color: rgb(1, 1, 1) });
  page.drawText('POTONG', { x: PAGE_WIDTH / 2 - 18, y: dividerCenterY - 3, size: 6.5, font: boldFont, color: rgb(0.45, 0.45, 0.45) });

  const bottomY = dividerCenterY - CUT_DIVIDER_HEIGHT / 2 - SECTION_GAP;
  drawSection(page, regularFont, boldFont, {
    label: 'SEBUT HARGA',
    noSiri: draft.noSeriSebatHarga,
    heading: draft.tajuk || 'SEBUT HARGA BAGI MEMBEKALKAN MODUL BAHASA MELAYU SEMESTER 1',
    draft,
    yTop: bottomY,
    sectionHeight: SECTION_HEIGHT,
  });

  return Buffer.from(await pdfDoc.save());
};
