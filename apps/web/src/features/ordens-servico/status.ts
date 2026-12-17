import type { PaymentMethod, WorkOrderStatus } from './types';

export const WORK_ORDER_STATUS_META: Record<
  WorkOrderStatus,
  { label: string; badge: string; dot: string }
> = {
  OPEN: {
    label: 'Aberta',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
  SCHEDULED: {
    label: 'Agendada',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  IN_PROGRESS: {
    label: 'Em execução',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  DONE: {
    label: 'Concluída',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  CANCELED: {
    label: 'Cancelada',
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
};

export const WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  'OPEN',
  'SCHEDULED',
  'IN_PROGRESS',
  'DONE',
  'CANCELED',
];

export const WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  OPEN: ['SCHEDULED', 'IN_PROGRESS', 'CANCELED'],
  SCHEDULED: ['OPEN', 'IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['SCHEDULED', 'DONE', 'CANCELED'],
  DONE: ['IN_PROGRESS'],
  CANCELED: ['OPEN'],
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  PIX: 'Pix',
  CASH: 'Dinheiro',
  CREDIT: 'Cartão de crédito',
  DEBIT: 'Cartão de débito',
  TRANSFER: 'Transferência',
};

export const PAYMENT_METHODS: PaymentMethod[] = ['PIX', 'CASH', 'CREDIT', 'DEBIT', 'TRANSFER'];

export const RECEIVABLE_STATUS_LABEL: Record<string, string> = {
  PENDING: 'A receber',
  PARTIAL: 'Parcialmente recebido',
  PAID: 'Recebido',
  CANCELED: 'Cancelado',
};

export function workOrderWhatsappLink(params: {
  name: string;
  phone?: string | null;
  number: number;
  total: number;
  scheduledAt?: string | null;
  status: WorkOrderStatus;
}) {
  const digits = (params.phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const phone = digits.length <= 11 ? `55${digits}` : digits;
  const firstName = params.name.split(' ')[0];
  const number = String(params.number).padStart(4, '0');
  const total = params.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const scheduled = params.scheduledAt
    ? new Date(params.scheduledAt).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const message =
    params.status === 'DONE'
      ? [
          `Olá, ${firstName}! Tudo bem?`,
          `Seu serviço nº ${number} da Bragança Higi&Clean foi concluído.`,
          `Valor total: ${total}.`,
          'Qualquer dúvida estou à disposição. Obrigado pela confiança!',
        ]
      : [
          `Olá, ${firstName}! Tudo bem?`,
          `Sobre a ordem de serviço nº ${number} da Bragança Higi&Clean.`,
          scheduled ? `Horário agendado: ${scheduled}.` : null,
          `Valor total: ${total}.`,
          'Qualquer dúvida estou à disposição.',
        ];

  return `https://wa.me/${phone}?text=${encodeURIComponent(message.filter(Boolean).join(' '))}`;
}
