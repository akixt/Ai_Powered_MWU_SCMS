import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { MWU_OFFICES } from '../data/mockClearance';
import type { CertificateRecord, ClearanceRequest } from '../types/clearance';

export interface ClearancePdfInput {
  certificate: CertificateRecord;
  request?: ClearanceRequest | null;
  verifyUrl: string;
  autoPrint?: boolean;
}

export interface GeneratedCertificatePdf {
  filename: string;
  blob: Blob;
  blobUrl: string;
}

function loadImageAsDataUrl(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        // Circular clip so the crest blends cleanly onto the white PDF sheet
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = src;
  });
}

function safePdfText(value: string | undefined | null, fallback = '-'): string {
  const text = (value ?? '').trim();
  if (!text) return fallback;
  // jsPDF standard fonts support WinAnsi/Latin characters cleanly
  return text.replace(/[^\x20-\xFF]/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
}

export async function generateCertificatePdf({
  certificate,
  request,
  verifyUrl,
  autoPrint = false,
}: ClearancePdfInput): Promise<GeneratedCertificatePdf> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  if (autoPrint) {
    doc.autoPrint();
  }

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 15;
  const contentWidth = pageWidth - margin * 2; // 180mm

  const formattedDate = new Date(certificate.issuedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const [crestDataUrl, qrDataUrl] = await Promise.all([
    loadImageAsDataUrl('/assets/aistudio/MWU_logo_new_fa09e595.jpg'),
    QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0B3C7A', light: '#FFFFFF' },
    }).catch(() => null),
  ]);

  // Outer document border
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(10, 10, pageWidth - 20, 277, 3, 3);

  // Header Crest + University Title
  let y = 18;
  if (crestDataUrl) {
    doc.addImage(crestDataUrl, 'JPEG', margin, y, 18, 18);
  } else {
    doc.setDrawColor(11, 60, 122);
    doc.setFillColor(11, 60, 122);
    doc.circle(margin + 9, y + 9, 9, 'FD');
  }

  const titleX = margin + 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(11, 60, 122); // #0B3C7A
  doc.text('MADDA WALABU UNIVERSITY', titleX, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Office of the Registrar - Official Student Clearance Slip', titleX, y + 11.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Slip No: ${safePdfText(certificate.serialNumber)}  |  Issued: ${formattedDate}`,
    titleX,
    y + 16.5
  );

  // Right status pill ("Cleared" or "Revoked")
  const isValid = certificate.status === 'Valid';
  const badgeText = isValid ? 'CLEARED' : safePdfText(certificate.status).toUpperCase();
  const badgeW = 24;
  const badgeH = 7.5;
  const badgeX = pageWidth - margin - badgeW;
  const badgeY = y + 3;
  doc.setFillColor(isValid ? 30 : 220, isValid ? 142 : 38, isValid ? 90 : 38);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(badgeText, badgeX + badgeW / 2, badgeY + 5, { align: 'center' });

  // Double Accent Header Line (Blue + Gold)
  y += 22;
  doc.setDrawColor(11, 60, 122);
  doc.setLineWidth(0.9);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setDrawColor(224, 168, 0); // #E0A800
  doc.setLineWidth(0.5);
  doc.line(margin, y + 1.3, pageWidth - margin, y + 1.3);

  // Student Details Box
  y += 7;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, 34, 2, 2, 'FD');

  const leftColX = margin + 4;
  const rightColX = margin + contentWidth / 2 + 2;
  const labelOffset = 31;

  const drawField = (x: number, rowY: number, label: string, value: string, mono = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x, rowY);

    doc.setFont(mono ? 'courier' : 'helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const maxW = contentWidth / 2 - labelOffset - 5;
    const clipped = doc.splitTextToSize(safePdfText(value), maxW)[0] ?? '-';
    doc.text(clipped, x + labelOffset, rowY);
  };

  drawField(leftColX, y + 8.5, 'Student Name:', certificate.studentName);
  drawField(rightColX, y + 8.5, 'University ID:', certificate.studentId, true);
  drawField(leftColX, y + 18, 'College:', certificate.faculty);
  drawField(rightColX, y + 18, 'Department:', request?.department ?? 'Information Systems');
  drawField(leftColX, y + 27.5, 'Clearance Type:', certificate.reason);
  drawField(rightColX, y + 27.5, 'Academic Year:', request?.academicYear ?? '2026/2027', true);

  // 8-Unit Approvals Table
  y += 42;
  const colWidths = [54, 62, 34, 30]; // sums to 180mm
  const rowH = 9.5;

  // Table header
  doc.setFillColor(11, 60, 122);
  doc.rect(margin, y, contentWidth, rowH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Clearance Unit', margin + 3.5, y + 6.2);
  doc.text('Approving Officer', margin + colWidths[0] + 3.5, y + 6.2);
  doc.text('Status', margin + colWidths[0] + colWidths[1] + 3.5, y + 6.2);
  doc.text('Date', pageWidth - margin - 3.5, y + 6.2, { align: 'right' });

  y += rowH;

  MWU_OFFICES.forEach((office, index) => {
    const step = request?.steps.find((s) => s.officeCode === office.code);
    const officerName = step?.reviewerName ?? office.sampleOfficer ?? 'Unit Officer';
    const dateText = step?.reviewedAt
      ? new Date(step.reviewedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : formattedDate.split(' ').slice(0, 2).join(' ');

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText(office.name.en), margin + 3.5, y + 6.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(safePdfText(officerName), margin + colWidths[0] + 3.5, y + 6.2);

    // Unit status badge
    const unitStatus = step?.status === 'Locked' ? 'Not Started' : step?.status ?? 'Approved';
    const [r, g, b] =
      unitStatus === 'Approved'
        ? [30, 142, 90]
        : unitStatus === 'Rejected'
        ? [220, 38, 38]
        : unitStatus === 'Not Started'
        ? [100, 116, 139]
        : [217, 119, 6];
    const pillX = margin + colWidths[0] + colWidths[1] + 3.5;
    doc.setFillColor(r, g, b);
    doc.roundedRect(pillX, y + 2.2, 23, 5.2, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    doc.text(safePdfText(unitStatus), pillX + 11.5, y + 5.7, { align: 'center' });

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(safePdfText(dateText), pageWidth - margin - 3.5, y + 6.2, { align: 'right' });

    y += rowH;
  });

  // Verification QR Code & Registrar Signature Section
  y += 12;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);

  y += 8;
  if (qrDataUrl) {
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, 27, 27, 1.5, 1.5, 'S');
    doc.addImage(qrDataUrl, 'PNG', margin + 1.5, y + 1.5, 24, 24);
  }

  const qrTextX = margin + 31;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('QR Verification Code', qrTextX, y + 6);

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 60, 122);
  doc.text(safePdfText(certificate.serialNumber), qrTextX, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Scan QR or enter serial on MWU Clearance portal', qrTextX, y + 16.5);
  doc.text(`Token: ${safePdfText(certificate.verificationToken)}`, qrTextX, y + 21.5);

  // Registrar Signature & Official Stamp
  const sigRightX = pageWidth - margin;
  const sigLineW = 64;
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(10);
  doc.setTextColor(11, 60, 122);
  doc.text(safePdfText(certificate.issuedBy), sigRightX - sigLineW / 2, y + 14, { align: 'center' });

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(sigRightX - sigLineW, y + 17, sigRightX, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Registrar Signature and Official Stamp', sigRightX - sigLineW / 2, y + 22, {
    align: 'center',
  });

  // Institutional Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Madda Walabu University · Bale Robe, Oromia, Ethiopia · Digitally Verified Student Clearance Certificate',
    pageWidth / 2,
    280,
    { align: 'center' }
  );

  const safeStudentId = certificate.studentId.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSerial = certificate.serialNumber.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `MWU_Clearance_Slip_${safeStudentId}_${safeSerial}.pdf`;

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  return { filename, blob, blobUrl };
}

export function triggerBlobDownload(blobUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
