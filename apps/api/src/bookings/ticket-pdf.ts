import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { getPublicWebOrigin } from '../common/ticket-code.js';

export interface PdfTicket {
  qrToken: string;
  qrUrl?: string;
  attendeeIndex: number;
  categoryName: string;
  admitCount: number;
}

export interface PdfBooking {
  bookingCode: string;
  customerName: string;
}

export interface PdfEvent {
  title: string;
  startsAt: Date;
  venueName: string;
  venueAddress: string;
  city: string;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;

const CARD_X = 48;
const CARD_Y = 44;
const CARD_W = PAGE_W - CARD_X * 2; // 499.28
const CARD_H = 744;
const PAD = 32;
const INNER_X = CARD_X + PAD;
const INNER_W = CARD_W - PAD * 2;
const TEAR_Y = 304;

const COLOR_BG = '#f4f1fa';
const COLOR_INK = '#120a24';
const COLOR_PRIMARY = '#8340df';
const COLOR_PRIMARY_DARK = '#54209f';
const COLOR_PRIMARY_SOFT = '#f3edfd';
const COLOR_CREAM = '#fff3e5';
const COLOR_LAVENDER = '#c9a9ff';
const COLOR_TEXT = '#1f1830';
const COLOR_MUTED = '#665e78';
const COLOR_BORDER = '#e2dbee';

/**
 * Replaces Unicode characters unsupported by PDFKit's built-in Helvetica (WinAnsi)
 * so values like "₹1" never render as garbled glyphs ("¹1").
 */
function pdfSafe(value: string): string {
  return value
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...');
}

function formatVenue(event: PdfEvent): string {
  const parts = [event.venueName, event.venueAddress]
    .map((s) => s?.trim())
    .filter(Boolean);
  const joined = parts.join(', ');
  const city = event.city?.trim();
  if (city && !joined.toLowerCase().includes(city.toLowerCase())) {
    return pdfSafe(joined ? `${joined}, ${city}` : city);
  }
  return pdfSafe(joined || city || '');
}

function resolveLogoPath(): string | null {
  const candidates = [
    join(process.cwd(), 'public', 'apple-touch-icon.png'),
    join(process.cwd(), 'public', 'logo.png'),
    join(process.cwd(), 'apps', 'api', 'public', 'apple-touch-icon.png'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

/** Renders one polished event-ticket PDF page per pass with its unique QR code. */
export async function buildTicketsPdf(
  booking: PdfBooking,
  event: PdfEvent,
  tickets: PdfTicket[],
): Promise<Buffer> {
  const logoPath = resolveLogoPath();
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: `Spotlight tickets - ${booking.bookingCode}`,
      Author: 'Spotlight Production',
      Subject: pdfSafe(event.title),
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const dateStr = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(event.startsAt);

  const timeStr = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(event.startsAt);

  const venueStr = formatVenue(event);
  const safeTitle = pdfSafe(event.title);
  const safeCustomer = pdfSafe(booking.customerName);
  const totalPasses = tickets.length;

  for (let idx = 0; idx < totalPasses; idx++) {
    const ticket = tickets[idx];
    const safeCategory = pdfSafe(ticket.categoryName);

    doc.addPage({ size: 'A4', margin: 0 });

    // Page canvas
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(COLOR_BG);

    // Outer ticket card
    doc
      .roundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 20)
      .fillAndStroke('#ffffff', COLOR_BORDER);

    // Clip-like dark top header band (rounded top corners)
    doc.save();
    doc.roundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 20).clip();
    doc.rect(CARD_X, CARD_Y, CARD_W, 134).fill(COLOR_INK);
    doc.rect(CARD_X, CARD_Y + 130, CARD_W, 4).fill(COLOR_PRIMARY);
    doc.restore();

    // Header brand + logo + E-TICKET pill
    const headerBrandX = logoPath ? INNER_X + 34 : INNER_X;
    if (logoPath) {
      doc.save();
      doc.roundedRect(INNER_X, CARD_Y + 20, 26, 26, 6).clip();
      doc.image(logoPath, INNER_X, CARD_Y + 20, { width: 26, height: 26 });
      doc.restore();
    }
    doc
      .fillColor(COLOR_LAVENDER)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('SPOTLIGHT PRODUCTION', headerBrandX, CARD_Y + 29, {
        characterSpacing: 2,
      });

    doc
      .roundedRect(CARD_X + CARD_W - PAD - 78, CARD_Y + 22, 78, 22, 11)
      .fill('#2b1a4e');
    doc
      .fillColor('#e9ddff')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('E-TICKET', CARD_X + CARD_W - PAD - 78, CARD_Y + 29, {
        width: 78,
        align: 'center',
        characterSpacing: 1,
      });

    // Event title in header
    doc
      .fillColor(COLOR_CREAM)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(safeTitle, INNER_X, CARD_Y + 56, {
        width: INNER_W,
        height: 58,
        ellipsis: true,
        lineGap: 2,
      });

    // 2x2 Event metadata grid
    const gridTop = CARD_Y + 158;
    const colGap = 24;
    const colW = (INNER_W - colGap) / 2;
    const rightX = INNER_X + colW + colGap;

    const drawMetaCell = (
      label: string,
      value: string,
      x: number,
      y: number,
      width: number,
    ) => {
      doc
        .fillColor(COLOR_MUTED)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(label, x, y, { width, characterSpacing: 1.2 });
      doc
        .fillColor(COLOR_TEXT)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(value, x, y + 13, { width, height: 30, ellipsis: true });
    };

    drawMetaCell('DATE & TIME', `${dateStr}  |  ${timeStr}`, INNER_X, gridTop, colW);
    drawMetaCell('VENUE', venueStr, rightX, gridTop, colW);
    drawMetaCell('PASS HOLDER', safeCustomer, INNER_X, gridTop + 56, colW);
    drawMetaCell('BOOKING CODE', booking.bookingCode, rightX, gridTop + 56, colW);

    // Perforated tear-line with side cutouts
    doc
      .save()
      .moveTo(CARD_X + 20, TEAR_Y)
      .lineTo(CARD_X + CARD_W - 20, TEAR_Y)
      .dash(5, { space: 5 })
      .lineWidth(1)
      .strokeColor('#d7cfe6')
      .stroke()
      .restore();

    doc.circle(CARD_X, TEAR_Y, 12).fill(COLOR_BG);
    doc.circle(CARD_X + CARD_W, TEAR_Y, 12).fill(COLOR_BG);
    doc
      .circle(CARD_X, TEAR_Y, 12)
      .lineWidth(1)
      .strokeColor(COLOR_BORDER)
      .stroke();
    doc
      .circle(CARD_X + CARD_W, TEAR_Y, 12)
      .lineWidth(1)
      .strokeColor(COLOR_BORDER)
      .stroke();
    // Clean outer edge mask for side notches
    doc.rect(CARD_X - 14, TEAR_Y - 14, 14, 28).fill(COLOR_BG);
    doc.rect(CARD_X + CARD_W, TEAR_Y - 14, 14, 28).fill(COLOR_BG);

    // Pass category row
    const passRowY = TEAR_Y + 26;
    doc
      .fillColor(COLOR_MUTED)
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(
        `PASS ${idx + 1} OF ${totalPasses}`,
        INNER_X,
        passRowY,
        { characterSpacing: 1.2 },
      );
    doc
      .fillColor(COLOR_INK)
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(safeCategory, INNER_X, passRowY + 13, {
        width: INNER_W - 118,
        height: 26,
        ellipsis: true,
      });

    // ADMITS badge
    const badgeW = 98;
    const badgeX = CARD_X + CARD_W - PAD - badgeW;
    doc.roundedRect(badgeX, passRowY + 8, badgeW, 28, 14).fill(COLOR_PRIMARY);
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`ADMITS ${ticket.admitCount}`, badgeX, passRowY + 17.5, {
        width: badgeW,
        align: 'center',
        characterSpacing: 0.9,
      });

    // QR Code in subtle bordered frame
    const qrBuffer = await QRCode.toBuffer(ticket.qrUrl ?? ticket.qrToken, {
      type: 'png',
      width: 600,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: COLOR_INK, light: '#ffffff' },
    });
    const qrSize = 210;
    const qrX = (PAGE_W - qrSize) / 2;
    const qrY = TEAR_Y + 94;
    const framePad = 14;

    doc
      .roundedRect(
        qrX - framePad,
        qrY - framePad,
        qrSize + framePad * 2,
        qrSize + framePad * 2,
        16,
      )
      .fillAndStroke('#ffffff', COLOR_BORDER);
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

    // Prominent Ticket Code pill directly beneath QR
    const codeY = qrY + qrSize + 30;
    const codePillW = 216;
    const codePillH = 38;
    const codePillX = (PAGE_W - codePillW) / 2;
    doc
      .roundedRect(codePillX, codeY, codePillW, codePillH, 10)
      .fillAndStroke(COLOR_PRIMARY_SOFT, '#d9c5fa');
    doc
      .fillColor(COLOR_PRIMARY_DARK)
      .font('Courier-Bold')
      .fontSize(16)
      .text(pdfSafe(ticket.qrToken), codePillX, codeY + 11, {
        width: codePillW,
        align: 'center',
        characterSpacing: 1.5,
      });

    // Concise gate instructions
    doc
      .fillColor(COLOR_MUTED)
      .font('Helvetica')
      .fontSize(9)
      .text(
        'Present this QR code at the gate for entry. Each pass is valid for a single scan only.',
        INNER_X + 16,
        codeY + codePillH + 18,
        { width: INNER_W - 32, align: 'center', lineGap: 2 },
      );

    // Bottom footer strip inside card
    const footY = CARD_Y + CARD_H - 34;
    doc
      .moveTo(INNER_X, footY - 14)
      .lineTo(CARD_X + CARD_W - PAD, footY - 14)
      .lineWidth(0.6)
      .strokeColor(COLOR_BORDER)
      .stroke();
    doc
      .fillColor(COLOR_MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text('Spotlight Production', INNER_X, footY, { width: INNER_W / 2 });
    let footerHost = 'localhost';
    try {
      footerHost = new URL(getPublicWebOrigin()).host;
    } catch {
      footerHost = '';
    }
    if (footerHost) {
      doc
        .fillColor(COLOR_MUTED)
        .font('Helvetica')
        .fontSize(8)
        .text(footerHost, INNER_X + INNER_W / 2, footY, {
          width: INNER_W / 2,
          align: 'right',
        });
    }
  }

  doc.end();
  return finished;
}
