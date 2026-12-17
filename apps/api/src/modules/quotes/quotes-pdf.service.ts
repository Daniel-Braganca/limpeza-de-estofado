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
  DRAFT: 'Rascunho',
  SENT: 'Enviado',
  WAITING_APPROVAL: 'Aguardando aprovação',
  APPROVED: 'Aprovado',
  REJECTED: 'Recusado',
  EXPIRED: 'Expirado',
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

@Injectable()
export class QuotesPdfService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  async build(quoteId: string): Promise<Buffer> {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        customer: true,
        items: { orderBy: { id: 'asc' } },
      },
    });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');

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

    // ── Título do documento ─────────────────────────────────────
    let y = 130;
    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('ORÇAMENTO', left, y);

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(MUTED)
      .text(`Nº ${String(quote.code).padStart(4, '0')}`, left, y + 24);

    // Caixa de status / datas (direita)
    const infoX = right - 200;
    doc
      .roundedRect(infoX, y - 6, 200, 58, 6)
      .fillAndStroke(SOFT, LINE);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Status', infoX + 10, y + 2)
      .font('Helvetica')
      .fillColor(BLUE)
      .text(STATUS_LABEL[quote.status] ?? quote.status, infoX + 10, y + 14);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .text('Emissão', infoX + 110, y + 2)
      .font('Helvetica')
      .fillColor(MUTED)
      .text(fmtDate(quote.issuedAt), infoX + 110, y + 14);
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .text('Validade', infoX + 10, y + 32)
      .font('Helvetica')
      .fillColor(MUTED)
      .text(fmtDate(quote.validUntil), infoX + 110, y + 32);

    // ── Dados do cliente ────────────────────────────────────────
    y += 76;
    doc
      .fillColor(NAVY)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('CLIENTE', left, y);

    y += 16;
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(quote.customer.name, left, y);

    const address = [
      [quote.customer.street, quote.customer.number].filter(Boolean).join(', '),
      quote.customer.complement,
      quote.customer.neighborhood,
      [quote.customer.city, quote.customer.state].filter(Boolean).join(' - '),
      quote.customer.cep,
    ]
      .filter(Boolean)
      .join(' • ');

    const contact = [
      quote.customer.phone && `Telefone: ${quote.customer.phone}`,
      quote.customer.whatsapp && `WhatsApp: ${quote.customer.whatsapp}`,
      quote.customer.email && `E-mail: ${quote.customer.email}`,
      quote.customer.cpf && `CPF: ${quote.customer.cpf}`,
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

    // ── Tabela de itens ─────────────────────────────────────────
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
    for (const item of quote.items) {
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

    // ── Totais ──────────────────────────────────────────────────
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

    totalLine('Subtotal', fmtMoney(quote.subtotal));
    if (Number(quote.discount) > 0) totalLine('Desconto', `- ${fmtMoney(quote.discount)}`);
    doc
      .moveTo(totalsX, y + 2)
      .lineTo(right, y + 2)
      .lineWidth(0.8)
      .strokeColor(LINE)
      .stroke();
    y += 8;
    totalLine('TOTAL', fmtMoney(quote.total), true, BLUE);

    if (quote.expectedPaymentMethod) {
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(MUTED)
        .text(
          `Forma de pagamento prevista: ${METHOD_LABEL[quote.expectedPaymentMethod] ?? quote.expectedPaymentMethod}`,
          left,
          y + 6,
          { width: contentWidth - 240 },
        );
    }

    // ── Observações / termos ────────────────────────────────────
    y += 30;
    const ensureSpace = (needed: number) => {
      if (y + needed > doc.page.height - 90) {
        doc.addPage();
        y = 50;
      }
    };

    if (quote.notes) {
      ensureSpace(50);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Observações', left, y);
      y = doc.y + 3;
      doc.fillColor(INK).font('Helvetica').fontSize(9).text(quote.notes, left, y, {
        width: contentWidth,
      });
      y = doc.y + 12;
    }

    const terms = quote.terms || company?.defaultTerms;
    if (terms) {
      ensureSpace(60);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Termos e condições', left, y);
      y = doc.y + 3;
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(terms, left, y, {
        width: contentWidth,
      });
      y = doc.y + 12;
    }

    if (company?.pixKey || company?.paymentInfo) {
      ensureSpace(50);
      doc
        .roundedRect(left, y, contentWidth, 42, 6)
        .fillAndStroke(SOFT, LINE);
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9).text('Pagamento', left + 12, y + 8);
      doc
        .fillColor(MUTED)
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          [company?.pixKey && `Pix: ${company.pixKey}`, company?.paymentInfo]
            .filter(Boolean)
            .join('   •   '),
          left + 12,
          y + 20,
          { width: contentWidth - 24 },
        );
      y += 52;
    }

    // ── Rodapé ──────────────────────────────────────────────────
    const footerY = doc.page.height - 60;
    doc
      .moveTo(left, footerY)
      .lineTo(right, footerY)
      .lineWidth(0.8)
      .strokeColor(LINE)
      .stroke();
    const footerCompany = [company?.name, company?.document, company?.city && company?.state ? `${company.city}/${company.state}` : company?.city]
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
      `Documento gerado em ${fmtDate(new Date())} • Orçamento nº ${String(quote.code).padStart(4, '0')}`,
      left,
      footerY + 20,
      { width: contentWidth, align: 'center' },
    );

    doc.end();
    return done;
  }
}
