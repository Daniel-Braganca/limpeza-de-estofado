import type { AppointmentStatus } from './types';

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; badge: string; dot: string }
> = {
  SCHEDULED: {
    label: 'Agendado',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
  CONFIRMED: {
    label: 'Confirmado',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  EN_ROUTE: {
    label: 'A caminho',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  IN_PROGRESS: {
    label: 'Em execução',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
  },
  DONE: {
    label: 'Concluído',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  CANCELED: {
    label: 'Cancelado',
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
};

export const NEXT_STATUS: Partial<
  Record<AppointmentStatus, { status: AppointmentStatus; label: string }>
> = {
  SCHEDULED: { status: 'CONFIRMED', label: 'Confirmar' },
  CONFIRMED: { status: 'EN_ROUTE', label: 'Sair para o atendimento' },
  EN_ROUTE: { status: 'IN_PROGRESS', label: 'Iniciar serviço' },
  IN_PROGRESS: { status: 'DONE', label: 'Concluir serviço' },
};

export function whatsappLink(params: {
  name: string;
  phone?: string | null;
  startAt: string;
  serviceType?: string | null;
}) {
  const digits = (params.phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const phone = digits.length <= 11 ? `55${digits}` : digits;
  const date = new Date(params.startAt);
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const firstName = params.name.split(' ')[0];
  const service = params.serviceType || 'higienização';
  const message = `Olá, ${firstName}! Confirmando seu atendimento de ${service} com a Bragança Higi&Clean em ${day} às ${time}. Podemos confirmar?`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
