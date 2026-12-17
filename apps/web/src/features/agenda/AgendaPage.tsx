import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Route,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { openWhatsApp } from '@/lib/whatsapp';
import { cn, formatBRL } from '@/lib/utils';
import { AppointmentModal } from './AppointmentModal';
import { NEXT_STATUS, STATUS_META } from './status';
import {
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  dateKey,
  durationMinutes,
  fmtDateLong,
  fmtDateShort,
  fmtMonthYear,
  fmtTime,
  formatDuration,
  monthGrid,
  sameDay,
  startOfDay,
  startOfWeek,
} from './dates';
import type { AgendaResponse, Appointment, AppointmentStatus } from './types';

type View = 'day' | 'week' | 'month';

const NEXT_ICONS: Partial<Record<AppointmentStatus, typeof Check>> = {
  CONFIRMED: Check,
  EN_ROUTE: Route,
  IN_PROGRESS: Play,
  DONE: CheckCheck,
};

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-card px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold text-ink mt-1">{value}</p>
    </div>
  );
}

function AppointmentCard({
  appointment,
  onEdit,
  onStatus,
  onCancel,
  disabled,
}: {
  appointment: Appointment;
  onEdit: (appointment: Appointment) => void;
  onStatus: (id: string, status: AppointmentStatus) => void;
  onCancel: (appointment: Appointment) => void;
  disabled: boolean;
}) {
  const meta = STATUS_META[appointment.status];
  const next = NEXT_STATUS[appointment.status];
  const NextIcon = next ? NEXT_ICONS[next.status] : undefined;
  const address = [
    appointment.customer.street,
    appointment.customer.number,
    appointment.customer.neighborhood,
    appointment.customer.city,
  ]
    .filter(Boolean)
    .join(', ');
  const value = appointment.expectedValue != null ? Number(appointment.expectedValue) : null;
  const canceled = appointment.status === 'CANCELED';

  return (
    <div
      className={cn(
        'bg-white rounded-xl border border-slate-200/80 shadow-card p-4 flex gap-4',
        canceled && 'opacity-60',
      )}
    >
      <div className="w-16 shrink-0">
        <div className="text-lg font-semibold text-ink leading-tight">
          {fmtTime(appointment.startAt)}
        </div>
        <div className="text-[11px] text-slate-500">
          {formatDuration(durationMinutes(appointment.startAt, appointment.endAt))}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            onClick={() => onEdit(appointment)}
            className="font-medium text-ink hover:underline truncate"
          >
            {appointment.customer.name}
          </button>
          <span
            className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', meta.badge)}
          >
            {meta.label}
          </span>
          {value != null && value > 0 && (
            <span className="text-xs font-semibold text-emerald-700">{formatBRL(value)}</span>
          )}
        </div>

        {appointment.serviceType && (
          <p className="text-sm text-slate-600 mt-0.5">{appointment.serviceType}</p>
        )}

        {address && (
          <div className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
            <MapPin size={13} className="mt-0.5 shrink-0" />
            <span className="truncate">{address}</span>
          </div>
        )}

        {appointment.notes && (
          <p className="mt-1 text-xs text-slate-500 line-clamp-2">{appointment.notes}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {next && NextIcon && (
            <button
              onClick={() => onStatus(appointment.id, next.status)}
              disabled={disabled}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-brand-navy text-white text-xs font-medium hover:bg-brand-navyLight disabled:opacity-60"
            >
              <NextIcon size={14} /> {next.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => openWhatsApp('APPOINTMENT', appointment.id)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-green-200 bg-green-50 text-green-700 text-xs font-medium hover:bg-green-100"
          >
            <MessageCircle size={14} /> WhatsApp
          </button>
          <button
            onClick={() => onEdit(appointment)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
          >
            <Pencil size={14} /> Editar
          </button>
          {!canceled && appointment.status !== 'DONE' && (
            <button
              onClick={() => onCancel(appointment)}
              disabled={disabled}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 disabled:opacity-60"
            >
              <X size={14} /> Cancelar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AgendaPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<View>('day');
  const [cursor, setCursor] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [modalDate, setModalDate] = useState<Date>(() => new Date());

  const range = useMemo(() => {
    if (view === 'day') {
      const from = startOfDay(cursor);
      return { from, to: addDays(from, 1) };
    }
    if (view === 'week') {
      const from = startOfWeek(cursor);
      return { from, to: addDays(from, 7) };
    }
    const grid = monthGrid(cursor);
    return { from: grid[0], to: addDays(grid[grid.length - 1], 1) };
  }, [view, cursor]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['appointments', range.from.toISOString(), range.to.toISOString()],
    queryFn: () =>
      api.get<AgendaResponse>(
        `/appointments?from=${encodeURIComponent(range.from.toISOString())}&to=${encodeURIComponent(
          range.to.toISOString(),
        )}`,
      ),
    placeholderData: (previous) => previous,
  });

  const items = data?.items ?? [];

  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const item of items) {
      const key = dateKey(new Date(item.startAt));
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [items]);

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      api.patch<Appointment>(`/appointments/${id}/status`, { status }),
    onSuccess: (_data, variables) => {
      toast.success(`Status atualizado para ${STATUS_META[variables.status].label.toLowerCase()}.`);
      qc.invalidateQueries({ queryKey: ['appointments'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (mutationError: Error) =>
      toast.error(mutationError.message || 'Erro ao atualizar status.'),
  });

  const goToday = () => setCursor(new Date());
  const goPrev = () =>
    setCursor((current) =>
      view === 'day' ? addDays(current, -1) : view === 'week' ? addDays(current, -7) : addMonths(current, -1),
    );
  const goNext = () =>
    setCursor((current) =>
      view === 'day' ? addDays(current, 1) : view === 'week' ? addDays(current, 7) : addMonths(current, 1),
    );

  const openNew = (date?: Date) => {
    setEditing(null);
    setModalDate(date ?? cursor);
    setModalOpen(true);
  };
  const openEdit = (appointment: Appointment) => {
    setEditing(appointment);
    setModalDate(new Date(appointment.startAt));
    setModalOpen(true);
  };
  const handleStatus = (id: string, status: AppointmentStatus) =>
    setStatus.mutate({ id, status });
  const handleCancel = (appointment: Appointment) => {
    if (confirm(`Cancelar o atendimento de ${appointment.customer.name}?`)) {
      setStatus.mutate({ id: appointment.id, status: 'CANCELED' });
    }
  };

  const title =
    view === 'day'
      ? fmtDateLong(cursor)
      : view === 'week'
        ? `${fmtDateShort(range.from)} – ${fmtDateShort(addDays(range.from, 6))}`
        : fmtMonthYear(cursor);

  const today = new Date();
  const dayItems = byDay.get(dateKey(cursor)) ?? [];
  const counts = data?.counts;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
            <button
              onClick={goPrev}
              className="h-9 w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-l-lg"
              aria-label="Anterior"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={goToday}
              className="h-9 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border-x border-slate-200"
            >
              Hoje
            </button>
            <button
              onClick={goNext}
              className="h-9 w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-r-lg"
              aria-label="Próximo"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-ink">{title}</h2>
          {isFetching && <Loader2 size={15} className="animate-spin text-slate-400" />}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
            {(
              [
                ['day', 'Dia'],
                ['week', 'Semana'],
                ['month', 'Mês'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setView(value)}
                className={cn(
                  'px-3 h-8 rounded-md text-sm font-medium transition-colors',
                  view === value
                    ? 'bg-brand-navy text-white'
                    : 'text-slate-600 hover:bg-slate-100',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => openNew()}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
          >
            <Plus size={18} /> Novo agendamento
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile label="Agendados" value={counts ? String(counts.SCHEDULED) : '—'} />
        <StatTile label="Confirmados" value={counts ? String(counts.CONFIRMED) : '—'} />
        <StatTile label="Concluídos" value={counts ? String(counts.DONE) : '—'} />
        <StatTile
          label="Valor previsto"
          value={data ? formatBRL(data.expectedValue) : '—'}
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
          {(error as Error).message || 'Erro ao carregar a agenda.'}
        </div>
      )}

      {view === 'day' && (
        <div className="space-y-3">
          {isLoading && (
            <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
              <Loader2 size={18} className="animate-spin" /> Carregando agenda...
            </div>
          )}

          {!isLoading && dayItems.length === 0 && (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
                <CalendarPlus size={24} />
              </div>
              <p className="font-medium text-ink">Nenhum agendamento neste dia</p>
              <p className="text-sm text-slate-500 mt-1">
                Crie um agendamento para organizar sua rotina.
              </p>
              <button
                onClick={() => openNew(cursor)}
                className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
              >
                <Plus size={18} /> Novo agendamento
              </button>
            </div>
          )}

          {!isLoading &&
            dayItems.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                onEdit={openEdit}
                onStatus={handleStatus}
                onCancel={handleCancel}
                disabled={setStatus.isPending}
              />
            ))}
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {Array.from({ length: 7 }, (_, index) => addDays(range.from, index)).map((day) => {
            const list = byDay.get(dateKey(day)) ?? [];
            const isToday = sameDay(day, today);
            return (
              <div
                key={dateKey(day)}
                className={cn(
                  'bg-white rounded-xl border border-slate-200/80 shadow-card p-3',
                  isToday && 'ring-2 ring-brand-blue/40',
                )}
              >
                <button
                  onClick={() => {
                    setCursor(day);
                    setView('day');
                  }}
                  className="w-full text-left mb-2"
                >
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    {WEEKDAYS_SHORT[day.getDay()]}
                  </div>
                  <div
                    className={cn(
                      'text-lg font-semibold leading-tight',
                      isToday ? 'text-brand-blue' : 'text-ink',
                    )}
                  >
                    {day.getDate()}
                  </div>
                </button>

                <div className="space-y-2">
                  {list.length === 0 && (
                    <p className="text-xs text-slate-400 py-1">Sem agendamentos</p>
                  )}
                  {list.map((appointment) => (
                    <button
                      key={appointment.id}
                      onClick={() => openEdit(appointment)}
                      className={cn(
                        'w-full text-left rounded-lg border border-slate-200 p-2 hover:bg-slate-50',
                        appointment.status === 'CANCELED' && 'opacity-60',
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            STATUS_META[appointment.status].dot,
                          )}
                        />
                        {fmtTime(appointment.startAt)}
                      </div>
                      <div className="truncate text-xs font-medium text-ink">
                        {appointment.customer.name}
                      </div>
                      {appointment.serviceType && (
                        <div className="truncate text-[11px] text-slate-500">
                          {appointment.serviceType}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'month' && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50/80 border-b border-slate-200">
            {WEEKDAYS_SHORT.map((label) => (
              <div
                key={label}
                className="py-2 text-center text-[11px] sm:text-xs font-medium text-slate-500"
              >
                {label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthGrid(cursor).map((day) => {
              const list = byDay.get(dateKey(day)) ?? [];
              const inMonth = day.getMonth() === cursor.getMonth();
              const isToday = sameDay(day, today);
              return (
                <button
                  key={dateKey(day)}
                  onClick={() => {
                    setCursor(day);
                    setView('day');
                  }}
                  className={cn(
                    'min-h-[70px] sm:min-h-[108px] border-b border-r border-slate-100 p-1 sm:p-1.5 text-left align-top hover:bg-slate-50 transition-colors',
                    !inMonth && 'bg-slate-50/40 text-slate-400',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'h-6 w-6 flex items-center justify-center rounded-full text-xs font-medium',
                        isToday && 'bg-brand-navy text-white',
                      )}
                    >
                      {day.getDate()}
                    </span>
                    {list.length > 0 && (
                      <span className="sm:hidden text-[10px] font-semibold text-brand-blue">
                        {list.length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 hidden sm:block space-y-0.5">
                    {list.slice(0, 2).map((appointment) => (
                      <div
                        key={appointment.id}
                        className="truncate rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-700"
                      >
                        {fmtTime(appointment.startAt)} {appointment.customer.name.split(' ')[0]}
                      </div>
                    ))}
                    {list.length > 2 && (
                      <div className="text-[10px] text-slate-500">+{list.length - 2} mais</div>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                    {list.slice(0, 4).map((appointment) => (
                      <span
                        key={appointment.id}
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          STATUS_META[appointment.status].dot,
                        )}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <AppointmentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        appointment={editing}
        defaultDate={modalDate}
      />
    </div>
  );
}
