import type { Receivable, ReceivableFilter, ReceivableStatus } from './types';

export const RECEIVABLE_STATUS_META: Record<
  ReceivableStatus,
  { label: string; badge: string }
> = {
  PENDING: {
    label: 'Pendente',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  PARTIAL: {
    label: 'Parcial',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  PAID: {
    label: 'Pago',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  CANCELED: {
    label: 'Cancelado',
    badge: 'bg-slate-100 text-slate-500 border-slate-200',
  },
};

export const RECEIVABLE_FILTERS: { value: ReceivableFilter; label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'PARTIAL', label: 'Parciais' },
  { value: 'OVERDUE', label: 'Em atraso' },
  { value: 'PAID', label: 'Pagas' },
  { value: 'CANCELED', label: 'Canceladas' },
];

export function isReceivableOverdue(receivable: Receivable) {
  if (receivable.status !== 'PENDING' && receivable.status !== 'PARTIAL') return false;
  if (!receivable.dueDate) return false;
  const due = new Date(receivable.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return due.getTime() < startOfToday.getTime();
}

export function receivableBadge(receivable: Receivable) {
  if (isReceivableOverdue(receivable)) {
    return { label: 'Em atraso', badge: 'bg-red-50 text-red-700 border-red-200' };
  }
  return RECEIVABLE_STATUS_META[receivable.status];
}
