import { Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument = require('pdfkit');
import { FilesService } from '../files/files.service';
import { PrismaService } from '../../prisma/prisma.service';

const NAVY = '#102A43';
const BLUE = '#2563EB';
const INK = '#1E293B';
const MUTED = '#64748B';
const LINE = '#E2E8F0';
const SOFT = '#F5F7FA';

const METHOD_LABEL: Record<string, string> = {
  PIX: 'Pix',
  CASH: 'Dinheiro',
  CREDIT: 'Cartão de crédito',
  DEBIT: 'Cartão de débito',
  TRANSFER: 'Transferência',
};

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Aberta',
  SCHEDULED: 'Agendada',
  IN_PROGRESS: 'Em execução',
  DONE: 'Concluída',
  CANCELED: 'Cancelada',
};

function fmtMoney(value: unknown) {
  return Number(value ?? 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function fmtDate(value?: Date | string | null) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function fmtDateTime(value?: Date | string | null) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

@Injectable()
export class WorkOrdersPdfService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  async build(workOrderId: string): Promise<Buffer> {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        customer: true,
        quote: { select: { code: true } },
        items: { orderBy: { id: 'asc' } },
        details: true,
        receivable: { include: { payments: { orderBy: { paidAt: 'asc' } } } },
      },
    });
    if (!workOrder) throw new NotFoundException('Ordem de serviço não encontrada.');

    const company =
      (await this.prisma.companySettings.findUnique({ where: { id: 'default' } })) ?? null;

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    const pageWidth = doc.page.width;
    const left = 40;
    const right = pageWidth - 40;
    const contentWidth = right - left;

    // ── Cabeçalho ────────────────────────────────────────────────
    doc.rect(0, 0, pageWidth, 110).fill(NAVY);

    const logo = await this.files.resolveImageSource(company?.logoUrl);
    if (logo) {
      try {
        doc.image(logo, left, 24, { fit: [150, 62] });
      } catch {
        /* logo opcional */
      }
    }

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(18)
      .text(company?.tradeName || company?.name || 'Bragança Higi&Clean', left, 62, {
        width: contentWidth,
        align: 'right',
      });

    const headerContact = [company?.phone, company?.email, company?.instagram]
      .filter(Boolean)
      .join('  •  ');
    if (headerContact) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#CBD5E1')
        .text(headerContact, left, 86, { width: contentWidth, align: 'right' });
    }

    // ── Título ───────────────────────────────────────────────────
    let y = 130;
    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('ORDEM DE SERVIÇO', left, y);

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(MUTED)
      .text(`Nº ${String(workOrder.number).padStart(4, '0')}`, left, y + 24);

    const infoX = right - 200;
    doc.roundedRect(infoX, y - 6, 200, 58, 6).fillAndStroke(SOFT, LINE);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Status', infoX + 10, y + 2)
      .font('Helvetica')
      .fillColor(BLUE)
      .text(STATUS_LABEL[workOrder.status] ?? workOrder.status, infoX + 10, y + 14);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .text('Agendado', infoX + 10, y + 32)
      .font('Helvetica')
      .fillColor(MUTED)
      .text(fmtDateTime(workOrder.scheduledAt), infoX + 70, y + 32, {
        width: 120,
        align: 'right',
      });
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .text('Emissão', infoX + 108, y + 2)
      .font('Helvetica')
      .fillColor(MUTED)
      .text(fmtDate(workOrder.createdAt), infoX + 108, y + 14);

    // ── Cliente ──────────────────────────────────────────────────
    y += 76;
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(11).text('CLIENTE', left, y);
    y += 16;
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(workOrder.customer.name, left, y);

    const address =
      workOrder.addressSnapshot &&
      typeof workOrder.addressSnapshot === 'object' &&
      'full' in workOrder.addressSnapshot
        ? String((workOrder.addressSnapshot as Record<string, unknown>).full ?? '')
        : '';

    const contact = [
      workOrder.customer.phone && `Telefone: ${workOrder.customer.phone}`,
      workOrder.customer.whatsapp && `WhatsApp: ${workOrder.customer.whatsapp}`,
      workOrder.customer.email && `E-mail: ${workOrder.customer.email}`,
    ]
      .filter(Boolean)
      .join('   •   ');

    y += 16;
    doc.font('Helvetica').fontSize(9).fillColor(MUTED);
    if (address) {
      doc.text(address, left, y, { width: contentWidth });
      y = doc.y + 2;
    }
    if (contact) {
      doc.text(contact, left, y, { width: contentWidth });
      y = doc.y;
    }

    // ── Itens ────────────────────────────────────────────────────
    y += 16;
    const colDesc = left + 8;
    const colQty = right - 200;
    const colUnit = right - 140;
    const colTotal = right - 72;

    const drawTableHeader = (top: number) => {
      doc.rect(left, top, contentWidth, 24).fill(NAVY);
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('DESCRIÇÃO', colDesc, top + 8)
        .text('QTD', colQty, top + 8, { width: 40, align: 'right' })
        .text('UNITÁRIO', colUnit, top + 8, { width: 60, align: 'right' })
        .text('TOTAL', colTotal, top + 8, { width: 64, align: 'right' });
    };

    drawTableHeader(y);
    y += 24;

    let rowIndex = 0;
    for (const item of workOrder.items) {
      const description = item.upholsteryType
        ? `${item.description} (${item.upholsteryType})`
        : item.description;
      doc.font('Helvetica').fontSize(9).fillColor(INK);
      const descHeight = doc.heightOfString(description, { width: colQty - colDesc - 10 });
      const rowHeight = Math.max(24, descHeight + 12);

      if (y + rowHeight + 24 > doc.page.height - 130) {
        doc.addPage();
        y = 50;
        drawTableHeader(y);
        y += 24;
      }

      if (rowIndex % 2 === 1) {
        doc.rect(left, y, contentWidth, rowHeight).fill(SOFT);
      }

      doc.fillColor(INK).font('Helvetica').fontSize(9);
      doc.text(description, colDesc, y + 6, { width: colQty - colDesc - 10 });
      doc.text(String(item.quantity), colQty, y + 6, { width: 40, align: 'right' });
      doc.text(fmtMoney(item.unitPrice), colUnit, y + 6, { width: 60, align: 'right' });
      doc
        .font('Helvetica-Bold')
        .text(fmtMoney(item.total), colTotal, y + 6, { width: 64, align: 'right' });

      y += rowHeight;
      doc
        .moveTo(left, y)
        .lineTo(right, y)
        .lineWidth(0.5)
        .strokeColor(LINE)
        .stroke();
      rowIndex += 1;
    }

    // ── Totais ───────────────────────────────────────────────────
    y += 14;
    const totalsX = right - 230;
    const totalLine = (label: string, value: string, bold = false, color = INK) => {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 11 : 9.5)
        .fillColor(bold ? NAVY : MUTED)
        .text(label, totalsX, y, { width: 130 });
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 11 : 9.5)
        .fillColor(color)
        .text(value, totalsX + 130, y, { width: 100, align: 'right' });
      y += bold ? 20 : 16;
    };

    totalLine('Subtotal', fmtMoney(workOrder.subtotal));
    if (Number(workOrder.discount) > 0) {
      totalLine('Desconto', `- ${fmtMoney(workOrder.discount)}`);
    }
    doc
      .moveTo(totalsX, y + 2)
      .lineTo(right, y + 2)
      .lineWidth(0.8)
      .strokeColor(LINE)
      .stroke();
    y += 8;
    totalLine('TOTAL', fmtMoney(workOrder.total), true, BLUE);

    const paid = workOrder.receivable
      ? workOrder.receivable.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
      : 0;
    if (workOrder.receivable && paid > 0) {
      totalLine('Pago', fmtMoney(paid));
      totalLine('Saldo', fmtMoney(workOrder.receivable.balance));
    }

    if (workOrder.paymentMethod) {
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(MUTED)
        .text(
          `Forma de pagamento: ${METHOD_LABEL[workOrder.paymentMethod] ?? workOrder.paymentMethod}`,
          left,
          y + 6,
          { width: contentWidth - 240 },
        );
    }

    // ── Detalhes do serviço ──────────────────────────────────────
    y += 30;
    const details = workOrder.details[0];
    const ensureSpace = (needed: number) => {
      if (y + needed > doc.page.height - 90) {
        doc.addPage();
        y = 50;
      }
    };

    const detailLines: string[] = [];
    if (details) {
      if (details.upholsteryType) detailLines.push(`Tipo de estofado: ${details.upholsteryType}`);
      if (details.seatsQty != null) detailLines.push(`Assentos: ${details.seatsQty}`);
      if (details.condition) detailLines.push(`Estado: ${details.condition}`);
      if (details.stains) detailLines.push(`Manchas: ${details.stains}`);
      if (details.fabricNotes) detailLines.push(`Tecido: ${details.fabricNotes}`);
      if (details.productsUsed) detailLines.push(`Produtos: ${details.productsUsed}`);
      if (details.procedures) detailLines.push(`Procedimentos: ${details.procedures}`);
    }

    if (detailLines.length) {
      ensureSpace(60);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Detalhes do serviço', left, y);
      y = doc.y + 3;
      doc
        .fillColor(INK)
        .font('Helvetica')
        .fontSize(9)
        .text(detailLines.join('\n'), left, y, { width: contentWidth });
      y = doc.y + 12;
    }

    if (workOrder.technicalNotes) {
      ensureSpace(50);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Observações técnicas', left, y);
      y = doc.y + 3;
      doc.fillColor(INK).font('Helvetica').fontSize(9).text(workOrder.technicalNotes, left, y, {
        width: contentWidth,
      });
      y = doc.y + 12;
    }

    if (workOrder.quote) {
      ensureSpace(30);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(MUTED)
        .text(
          `Referente ao orçamento nº ${String(workOrder.quote.code).padStart(4, '0')}`,
          left,
          y,
        );
      y = doc.y + 6;
    }

    // ── Assinaturas ──────────────────────────────────────────────
    ensureSpace(90);
    y += 20;
    const half = contentWidth / 2 - 20;
    doc
      .moveTo(left, y)
      .lineTo(left + half, y)
      .lineWidth(0.8)
      .strokeColor(MUTED)
      .stroke();
    doc
      .moveTo(right - half, y)
      .lineTo(right, y)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(MUTED)
      .text('Assinatura do cliente', left, y + 5, { width: half, align: 'center' })
      .text('Bragança Higi&Clean', right - half, y + 5, { width: half, align: 'center' });
    y += 30;

    // ── Rodapé ───────────────────────────────────────────────────
    const footerY = doc.page.height - 60;
    doc
      .moveTo(left, footerY)
      .lineTo(right, footerY)
      .lineWidth(0.8)
      .strokeColor(LINE)
      .stroke();
    const footerCompany = [
      company?.name,
      company?.document,
      company?.city && company?.state ? `${company.city}/${company.state}` : company?.city,
    ]
      .filter(Boolean)
      .join('  •  ');
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text(footerCompany || 'Bragança Higi&Clean', left, footerY + 8, {
        width: contentWidth,
        align: 'center',
      });
    doc.text(
      `Documento gerado em ${fmtDate(new Date())} • Ordem de serviço nº ${String(workOrder.number).padStart(4, '0')}`,
      left,
      footerY + 20,
      { width: contentWidth, align: 'center' },
    );

    doc.end();
    return done;
  }
}
