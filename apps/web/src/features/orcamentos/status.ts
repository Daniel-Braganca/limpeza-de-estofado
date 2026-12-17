import type { PaymentMethod, QuoteStatus } from './types';

export const QUOTE_STATUS_META: Record<
  QuoteStatus,
  { label: string; badge: string; dot: string }
> = {
  DRAFT: {
    label: 'Rascunho',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
  SENT: {
    label: 'Enviado',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  WAITING_APPROVAL: {
    label: 'Aguardando aprovação',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  APPROVED: {
    label: 'Aprovado',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  REJECTED: {
    label: 'Recusado',
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
  EXPIRED: {
    label: 'Expirado',
    badge: 'bg-slate-100 text-slate-500 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export const QUOTE_STATUSES: QuoteStatus[] = [
  'DRAFT',
  'SENT',
  'WAITING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  PIX: 'Pix',
  CASH: 'Dinheiro',
  CREDIT: 'Cartão de crédito',
  DEBIT: 'Cartão de débito',
  TRANSFER: 'Transferência',
};

export const PAYMENT_METHODS: PaymentMethod[] = ['PIX', 'CASH', 'CREDIT', 'DEBIT', 'TRANSFER'];

export function quoteWhatsappLink(params: {
  name: string;
  phone?: string | null;
  code: number;
  total: number;
  validUntil?: string | null;
}) {
  const digits = (params.phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const phone = digits.length <= 11 ? `55${digits}` : digits;
  const firstName = params.name.split(' ')[0];
  const number = String(params.code).padStart(4, '0');
  const total = params.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const valid = params.validUntil
    ? new Date(params.validUntil).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : null;
  const message = [
    `Olá, ${firstName}! Tudo bem?`,
    `Segue seu orçamento nº ${number} da Bragança Higi&Clean no valor de ${total}.`,
    valid ? `Validade: ${valid}.` : null,
    'Qualquer dúvida estou à disposição. Podemos confirmar?',
  ]
    .filter(Boolean)
    .join(' ');
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
