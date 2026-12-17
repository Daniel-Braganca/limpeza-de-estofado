import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { combineDateTime, dateKey, durationMinutes, timeKey } from './dates';
import type { Appointment, AppointmentCustomer, CustomerSearchResponse } from './types';

const SERVICE_SUGGESTIONS = [
  'Sofá 2 lugares',
  'Sofá 3 lugares',
  'Sofá 4 lugares',
  'Sofá retrátil',
  'Poltrona',
  'Colchão de solteiro',
  'Colchão de casal',
  'Colchão king',
  'Cadeiras (conjunto)',
  'Tapete',
  'Almofadas',
  'Higienização automotiva',
  'Impermeabilização',
];

const DURATIONS = ['30', '45', '60', '90', '120', '150', '180', '240', '300', '480'];

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

function parseMoney(value: string) {
  const raw = value.trim();
  if (!raw) return undefined;
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function AppointmentModal({
  open,
  onClose,
  appointment,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  appointment: Appointment | null;
  defaultDate?: Date;
}) {
  const qc = useQueryClient();

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customer, setCustomer] = useState<AppointmentCustomer | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('08:00');
  const [duration, setDuration] = useState('60');
  const [serviceType, setServiceType] = useState('');
  const [expectedValue, setExpectedValue] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (appointment) {
      const start = new Date(appointment.startAt);
      setCustomerId(appointment.customerId);
      setCustomer(appointment.customer);
      setQuery(appointment.customer.name);
      setDate(dateKey(start));
      setTime(timeKey(start));
      setDuration(String(durationMinutes(appointment.startAt, appointment.endAt)));
      setServiceType(appointment.serviceType || '');
      setExpectedValue(
        appointment.expectedValue != null
          ? Number(appointment.expectedValue).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : '',
      );
      setNotes(appointment.notes || '');
    } else {
      const base = defaultDate ? new Date(defaultDate) : new Date();
      setCustomerId(null);
      setCustomer(null);
      setQuery('');
      setDate(dateKey(base));
      setTime('08:00');
      setDuration('60');
      setServiceType('');
      setExpectedValue('');
      setNotes('');
    }
    setShowResults(false);
  }, [open, appointment, defaultDate]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: results, isFetching } = useQuery({
    queryKey: ['customer-search', debounced],
    queryFn: () =>
      api.get<CustomerSearchResponse>(
        `/customers?search=${encodeURIComponent(debounced)}&pageSize=8`,
      ),
    enabled: open && debounced.length >= 2 && !customerId,
  });

  const { data: services } = useQuery({
    queryKey: ['services'],
    queryFn: () =>
      api.get<{ id: string; name: string; basePrice: string | number }[]>('/services'),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const serviceOptions = services?.length
    ? services.map((service) => service.name)
    : SERVICE_SUGGESTIONS;

  function invalidateAgenda() {
    qc.invalidateQueries({ queryKey: ['appointments'] });
    qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!customerId) throw new Error('Selecione o cliente.');
      if (!date || !time) throw new Error('Informe a data e o horário.');
      const startAt = combineDateTime(date, time);
      if (isNaN(startAt.getTime())) throw new Error('Data/hora inválida.');

      const parsedValue = parseMoney(expectedValue);
      if (parsedValue !== undefined && (Number.isNaN(parsedValue) || parsedValue < 0)) {
        throw new Error('Valor previsto inválido.');
      }

      const payload = {
        customerId,
        startAt: startAt.toISOString(),
        durationMinutes: Number(duration),
        serviceType: serviceType.trim() || undefined,
        expectedValue: parsedValue,
        notes: notes.trim() || undefined,
      };

      if (appointment) return api.patch<Appointment>(`/appointments/${appointment.id}`, payload);
      return api.post<Appointment>('/appointments', payload);
    },
    onSuccess: () => {
      toast.success(appointment ? 'Agendamento atualizado.' : 'Agendamento criado.');
      invalidateAgenda();
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar agendamento.'),
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/appointments/${appointment?.id}`),
    onSuccess: () => {
      toast.success('Agendamento removido.');
      invalidateAgenda();
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao remover agendamento.'),
  });

  if (!open) return null;

  const address = [customer?.street, customer?.number, customer?.neighborhood, customer?.city]
    .filter(Boolean)
    .join(', ');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {appointment ? 'Editar agendamento' : 'Novo agendamento'}
            </h2>
            <p className="text-sm text-slate-500">
              {appointment
                ? 'Altere os dados ou remarque o atendimento.'
                : 'Vincule um cliente, escolha data e horário.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-md hover:bg-slate-100 text-slate-500"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1">Cliente *</span>
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setShowResults(true);
                  if (customerId) {
                    setCustomerId(null);
                    setCustomer(null);
                  }
                }}
                onFocus={() => setShowResults(true)}
                placeholder="Buscar cliente por nome ou telefone..."
                className={`${inputCls} pl-10 pr-9`}
                autoComplete="off"
              />
              {customerId && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerId(null);
                    setCustomer(null);
                    setQuery('');
                    setShowResults(false);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:bg-slate-100"
                  aria-label="Limpar cliente"
                >
                  <X size={15} />
                </button>
              )}

              {showResults && !customerId && debounced.length >= 2 && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
                  {isFetching && (
                    <div className="px-3 py-3 text-sm text-slate-500 flex items-center gap-2">
                      <Loader2 size={15} className="animate-spin" /> Buscando clientes...
                    </div>
                  )}
                  {!isFetching && (results?.items?.length || 0) === 0 && (
                    <div className="px-3 py-3 text-sm text-slate-500">
                      Nenhum cliente encontrado. Cadastre em “Clientes”.
                    </div>
                  )}
                  {!isFetching &&
                    results?.items?.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          setCustomerId(item.id);
                          setCustomer(item);
                          setQuery(item.name);
                          setShowResults(false);
                        }}
                        className="w-full text-left px-3 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0"
                      >
                        <div className="text-sm font-medium text-ink">{item.name}</div>
                        <div className="text-xs text-slate-500">
                          {[item.phone || item.whatsapp, item.city].filter(Boolean).join(' • ') ||
                            'Sem telefone'}
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
            {customer && (
              <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
                <MapPin size={13} className="mt-0.5 shrink-0" />
                <span>{address || 'Cliente sem endereço cadastrado.'}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Data *</span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={inputCls}
                required
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Hora *</span>
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={inputCls}
                required
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Duração</span>
              <select
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                className={inputCls}
              >
                {DURATIONS.map((value) => (
                  <option key={value} value={value}>
                    {Number(value) < 60
                      ? `${value} min`
                      : Number(value) % 60 === 0
                        ? `${Number(value) / 60}h`
                        : `${Math.floor(Number(value) / 60)}h${String(Number(value) % 60).padStart(2, '0')}`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Serviço</span>
              <input
                value={serviceType}
                onChange={(event) => {
                  const value = event.target.value;
                  setServiceType(value);
                  const match = services?.find((service) => service.name === value);
                  if (match) {
                    const price = Number(match.basePrice);
                    if (Number.isFinite(price)) {
                      setExpectedValue(
                        price.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }),
                      );
                    }
                  }
                }}
                list="agenda-servicos"
                placeholder="Ex.: Sofá 3 lugares"
                className={inputCls}
              />
              <datalist id="agenda-servicos">
                {serviceOptions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">
                Valor previsto (R$)
              </span>
              <input
                value={expectedValue}
                onChange={(event) => setExpectedValue(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                className={inputCls}
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Observações</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Detalhes do atendimento, referências de endereço..."
              className={`${inputCls} min-h-[80px] py-2 h-auto`}
            />
          </label>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
            {appointment ? (
              <button
                type="button"
                onClick={() => {
                  if (confirm('Remover este agendamento?')) remove.mutate();
                }}
                disabled={remove.isPending || save.isPending}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-60"
              >
                {remove.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Trash2 size={15} />
                )}
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={save.isPending}
                className="h-10 px-5 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-70 inline-flex items-center gap-2"
              >
                {save.isPending && <Loader2 size={16} className="animate-spin" />}
                {appointment ? 'Salvar alterações' : 'Agendar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
