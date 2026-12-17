import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { moneyInput, parseMoney, toNumber } from './money';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from './status';
import type {
  AppointmentOption,
  CustomerSearchResponse,
  PaymentMethod,
  QuoteOption,
  Service,
  WorkOrder,
  WorkOrderCustomer,
} from './types';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const labelCls = 'block text-xs font-medium text-slate-600 mb-1';

type DraftItem = {
  key: string;
  serviceId: string;
  description: string;
  upholsteryType: string;
  quantity: string;
  unitPrice: string;
};

let itemSeq = 0;
function newItem(): DraftItem {
  itemSeq += 1;
  return {
    key: `wo-item-${Date.now()}-${itemSeq}`,
    serviceId: '',
    description: '',
    upholsteryType: '',
    quantity: '1',
    unitPrice: '',
  };
}

function dateInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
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

function addressOf(customer: WorkOrderCustomer | null) {
  if (!customer) return '';
  return [
    [customer.street, customer.number].filter(Boolean).join(', '),
    customer.complement,
    customer.neighborhood,
    [customer.city, customer.state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' • ');
}

type DetailsDraft = {
  upholsteryType: string;
  seatsQty: string;
  condition: string;
  stains: string;
  fabricNotes: string;
  productsUsed: string;
  procedures: string;
};

const emptyDetails: DetailsDraft = {
  upholsteryType: '',
  seatsQty: '',
  condition: '',
  stains: '',
  fabricNotes: '',
  productsUsed: '',
  procedures: '',
};

export function WorkOrderFormModal({
  open,
  onClose,
  workOrder,
}: {
  open: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
}) {
  const qc = useQueryClient();

  const [customerId, setCustomerId] = useState('');
  const [customer, setCustomer] = useState<WorkOrderCustomer | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [showResults, setShowResults] = useState(false);

  const [quoteId, setQuoteId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [discount, setDiscount] = useState('');
  const [technicalNotes, setTechnicalNotes] = useState('');
  const [details, setDetails] = useState<DetailsDraft>(emptyDetails);
  const [items, setItems] = useState<DraftItem[]>([newItem()]);

  const isEdit = Boolean(workOrder);

  useEffect(() => {
    if (!open) return;
    if (workOrder) {
      setCustomerId(workOrder.customerId);
      setCustomer(workOrder.customer);
      setQuery(workOrder.customer.name);
      setQuoteId(workOrder.quoteId || '');
      setAppointmentId(workOrder.appointmentId || '');
      setScheduledDate(dateInput(workOrder.scheduledAt));
      setScheduledTime(timeInput(workOrder.scheduledAt));
      setPaymentMethod(workOrder.paymentMethod || '');
      setDiscount(Number(workOrder.discount) > 0 ? moneyInput(workOrder.discount) : '');
      setTechnicalNotes(workOrder.technicalNotes || '');
      const detail = workOrder.details?.[0];
      setDetails({
        upholsteryType: detail?.upholsteryType || '',
        seatsQty: detail?.seatsQty != null ? String(detail.seatsQty) : '',
        condition: detail?.condition || '',
        stains: detail?.stains || '',
        fabricNotes: detail?.fabricNotes || '',
        productsUsed: detail?.productsUsed || '',
        procedures: detail?.procedures || '',
      });
      setItems(
        workOrder.items.length
          ? workOrder.items.map((item) => {
              itemSeq += 1;
              return {
                key: `wo-item-${Date.now()}-${itemSeq}`,
                serviceId: item.serviceId || '',
                description: item.description,
                upholsteryType: item.upholsteryType || '',
                quantity: String(item.quantity),
                unitPrice: moneyInput(item.unitPrice),
              };
            })
          : [newItem()],
      );
    } else {
      setCustomerId('');
      setCustomer(null);
      setQuery('');
      setQuoteId('');
      setAppointmentId('');
      setScheduledDate('');
      setScheduledTime('');
      setPaymentMethod('');
      setDiscount('');
      setTechnicalNotes('');
      setDetails(emptyDetails);
      setItems([newItem()]);
    }
    setShowResults(false);
  }, [open, workOrder]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: results, isFetching } = useQuery({
    queryKey: ['wo-customer-search', debounced],
    queryFn: () =>
      api.get<CustomerSearchResponse>(
        `/customers?search=${encodeURIComponent(debounced)}&pageSize=8`,
      ),
    enabled: open && debounced.length >= 2 && !customerId,
  });

  const { data: services } = useQuery({
    queryKey: ['services'],
    queryFn: () => api.get<Service[]>('/services'),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const { data: quotes } = useQuery({
    queryKey: ['wo-quote-options'],
    queryFn: () => api.get<{ items: QuoteOption[] }>('/quotes?status=APPROVED&pageSize=50'),
    enabled: open && !isEdit,
  });

  const appointmentRange = useMemo(() => {
    const from = new Date();
    from.setDate(from.getDate() - 30);
    const to = new Date();
    to.setDate(to.getDate() + 120);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
    };
  }, []);

  const { data: appointments } = useQuery({
    queryKey: ['wo-appointment-options', appointmentRange.from, appointmentRange.to],
    queryFn: () =>
      api.get<{ items: AppointmentOption[] }>(
        `/appointments?from=${encodeURIComponent(appointmentRange.from)}&to=${encodeURIComponent(
          appointmentRange.to,
        )}`,
      ),
    enabled: open && !isEdit,
  });

  const eligibleQuotes = useMemo(
    () => (quotes?.items ?? []).filter((quote) => !quote.workOrder),
    [quotes],
  );
  const eligibleAppointments = useMemo(
    () =>
      (appointments?.items ?? []).filter(
        (appointment) => !appointment.workOrderId && appointment.status !== 'CANCELED',
      ),
    [appointments],
  );

  const subtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const qty = Number(item.quantity) || 0;
        const price = parseMoney(item.unitPrice);
        if (price === undefined || Number.isNaN(price)) return sum;
        return sum + qty * price;
      }, 0),
    [items],
  );
  const discountValue = parseMoney(discount) ?? 0;
  const total = Math.max(0, subtotal - (Number.isNaN(discountValue) ? 0 : discountValue));

  function useQuote(quote: QuoteOption) {
    setQuoteId(quote.id);
    setAppointmentId('');
    setCustomerId(quote.customerId);
    setCustomer(quote.customer);
    setQuery(quote.customer.name);
    setShowResults(false);
    setDiscount(Number(quote.discount) > 0 ? moneyInput(quote.discount) : '');
    setPaymentMethod(quote.expectedPaymentMethod || '');
    setTechnicalNotes(quote.notes || '');
    setItems(
      quote.items.map((item) => {
        itemSeq += 1;
        return {
          key: `wo-item-${Date.now()}-${itemSeq}`,
          serviceId: item.serviceId || '',
          description: item.description,
          upholsteryType: item.upholsteryType || '',
          quantity: String(item.quantity),
          unitPrice: moneyInput(item.unitPrice),
        };
      }),
    );
  }

  function useAppointment(appointment: AppointmentOption) {
    setAppointmentId(appointment.id);
    setQuoteId('');
    setCustomerId(appointment.customerId);
    setCustomer(appointment.customer);
    setQuery(appointment.customer.name);
    setShowResults(false);
    setScheduledDate(dateInput(appointment.startAt));
    setScheduledTime(timeInput(appointment.startAt));
    setItems([
      {
        ...newItem(),
        description: appointment.serviceType || 'Serviço de higienização',
        unitPrice:
          appointment.expectedValue != null ? moneyInput(appointment.expectedValue) : '',
      },
    ]);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!customerId) throw new Error('Selecione o cliente da ordem de serviço.');

      const cleanItems = items
        .map((item) => {
          const description = item.description.trim();
          const quantity = Number(item.quantity);
          const unitPrice = parseMoney(item.unitPrice);
          return { ...item, description, quantity, unitPrice };
        })
        .filter((item) => item.description.length > 0);

      if (!cleanItems.length) {
        throw new Error('Adicione pelo menos um item à ordem de serviço.');
      }

      for (const item of cleanItems) {
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          throw new Error('A quantidade de cada item deve ser um número inteiro maior que zero.');
        }
        if (item.unitPrice === undefined || Number.isNaN(item.unitPrice) || item.unitPrice < 0) {
          throw new Error('Informe um valor unitário válido em todos os itens.');
        }
      }

      const parsedDiscount = parseMoney(discount);
      if (parsedDiscount !== undefined && (Number.isNaN(parsedDiscount) || parsedDiscount < 0)) {
        throw new Error('Desconto inválido.');
      }

      const detailsPayload = {
        upholsteryType: details.upholsteryType.trim() || null,
        seatsQty: details.seatsQty ? Number(details.seatsQty) : null,
        condition: details.condition.trim() || null,
        stains: details.stains.trim() || null,
        fabricNotes: details.fabricNotes.trim() || null,
        productsUsed: details.productsUsed.trim() || null,
        procedures: details.procedures.trim() || null,
      };

      const payload: Record<string, unknown> = {
        customerId,
        scheduledAt:
          scheduledDate && scheduledTime
            ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
            : null,
        paymentMethod: paymentMethod || null,
        discount: parsedDiscount ?? 0,
        technicalNotes: technicalNotes.trim() || null,
        details: detailsPayload,
        items: cleanItems.map((item) => ({
          serviceId: item.serviceId || null,
          description: item.description,
          upholsteryType: item.upholsteryType.trim() || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      };

      if (workOrder) return api.patch<WorkOrder>(`/work-orders/${workOrder.id}`, payload);

      if (quoteId) payload.quoteId = quoteId;
      if (appointmentId) payload.appointmentId = appointmentId;
      return api.post<WorkOrder>('/work-orders', payload);
    },
    onSuccess: () => {
      toast.success(workOrder ? 'Ordem de serviço atualizada.' : 'Ordem de serviço criada.');
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      qc.invalidateQueries({ queryKey: ['quotes'] });
      qc.invalidateQueries({ queryKey: ['appointments'] });
      qc.invalidateQueries({ queryKey: ['wo-quote-options'] });
      qc.invalidateQueries({ queryKey: ['wo-appointment-options'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar ordem de serviço.'),
  });

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function pickService(key: string, serviceId: string) {
    const service = services?.find((entry) => entry.id === serviceId);
    updateItem(key, {
      serviceId,
      ...(service
        ? { description: service.name, unitPrice: moneyInput(service.basePrice) }
        : {}),
    });
  }

  if (!open) return null;

  const linkedQuote = workOrder?.quote;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-4xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {workOrder
                ? `Editar ordem de serviço #${String(workOrder.number).padStart(4, '0')}`
                : 'Nova ordem de serviço'}
            </h2>
            <p className="text-sm text-slate-500">
              Registre a execução, os itens e os detalhes técnicos do atendimento.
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

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {!isEdit && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <label className="block">
                <span className={labelCls}>Gerar a partir de orçamento aprovado</span>
                <select
                  value={quoteId}
                  onChange={(event) => {
                    const quote = eligibleQuotes.find((entry) => entry.id === event.target.value);
                    if (quote) useQuote(quote);
                    else setQuoteId('');
                  }}
                  className={inputCls}
                >
                  <option value="">Não vincular</option>
                  {eligibleQuotes.map((quote) => (
                    <option key={quote.id} value={quote.id}>
                      #{String(quote.code).padStart(4, '0')} • {quote.customer.name} •{' '}
                      {formatBRL(toNumber(quote.total))}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelCls}>Gerar a partir de agendamento</span>
                <select
                  value={appointmentId}
                  onChange={(event) => {
                    const appointment = eligibleAppointments.find(
                      (entry) => entry.id === event.target.value,
                    );
                    if (appointment) useAppointment(appointment);
                    else setAppointmentId('');
                  }}
                  className={inputCls}
                >
                  <option value="">Não vincular</option>
                  {eligibleAppointments.map((appointment) => (
                    <option key={appointment.id} value={appointment.id}>
                      {formatDateTime(appointment.startAt)} • {appointment.customer.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {isEdit && linkedQuote && (
            <div className="flex items-center gap-2 rounded-lg border border-brand-blue/30 bg-brand-blueLight/60 px-3 py-2 text-sm text-brand-navy">
              <Link2 size={16} /> Vinculada ao orçamento #
              {String(linkedQuote.code).padStart(4, '0')}
            </div>
          )}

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
                    setCustomerId('');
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
                    setCustomerId('');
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
                        onClick={() => {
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
              <p className="mt-1.5 text-xs text-slate-500">
                {[customer.phone || customer.whatsapp, customer.email, addressOf(customer)]
                  .filter(Boolean)
                  .join(' • ') || 'Cliente sem contato cadastrado.'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <label className="block">
              <span className={labelCls}>Data agendada</span>
              <input
                type="date"
                value={scheduledDate}
                onChange={(event) => {
                  setScheduledDate(event.target.value);
                  if (event.target.value && !scheduledTime) setScheduledTime('08:00');
                }}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Hora</span>
              <input
                type="time"
                value={scheduledTime}
                onChange={(event) => setScheduledTime(event.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Forma de pagamento</span>
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod | '')}
                className={inputCls}
              >
                <option value="">Não informar</option>
                {PAYMENT_METHODS.map((value) => (
                  <option key={value} value={value}>
                    {PAYMENT_METHOD_LABEL[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>Desconto (R$)</span>
              <input
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                className={inputCls}
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-700">Itens do serviço *</span>
              <button
                type="button"
                onClick={() => setItems((current) => [...current, newItem()])}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus size={14} /> Adicionar item
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, index) => {
                const qty = Number(item.quantity) || 0;
                const price = parseMoney(item.unitPrice);
                const lineTotal =
                  price === undefined || Number.isNaN(price) ? 0 : qty * price;

                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block">
                          <span className={labelCls}>Serviço do catálogo</span>
                          <select
                            value={item.serviceId}
                            onChange={(event) => pickService(item.key, event.target.value)}
                            className={inputCls}
                          >
                            <option value="">Personalizado</option>
                            {services?.map((service) => (
                              <option key={service.id} value={service.id}>
                                {service.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className={labelCls}>Descrição *</span>
                          <input
                            value={item.description}
                            onChange={(event) =>
                              updateItem(item.key, { description: event.target.value })
                            }
                            placeholder="Ex.: Higienização de sofá 3 lugares"
                            className={inputCls}
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((current) =>
                            current.length > 1
                              ? current.filter((entry) => entry.key !== item.key)
                              : current,
                          )
                        }
                        disabled={items.length === 1}
                        className="mt-5 p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:text-slate-400 disabled:hover:bg-transparent"
                        aria-label={`Remover item ${index + 1}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="block">
                        <span className={labelCls}>Tipo de estofado</span>
                        <input
                          value={item.upholsteryType}
                          onChange={(event) =>
                            updateItem(item.key, { upholsteryType: event.target.value })
                          }
                          placeholder="Tecido, couro..."
                          className={inputCls}
                        />
                      </label>
                      <label className="block">
                        <span className={labelCls}>Qtd.</span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(item.key, { quantity: event.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="block">
                        <span className={labelCls}>Valor unit. (R$)</span>
                        <input
                          value={item.unitPrice}
                          onChange={(event) =>
                            updateItem(item.key, { unitPrice: event.target.value })
                          }
                          inputMode="decimal"
                          placeholder="0,00"
                          className={inputCls}
                        />
                      </label>
                      <div>
                        <span className={labelCls}>Total do item</span>
                        <div className="h-10 flex items-center justify-end px-3 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-ink">
                          {formatBRL(lineTotal)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-700">Detalhes técnicos</span>
              <span className="text-xs text-slate-400">Opcional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className={labelCls}>Tipo de estofado</span>
                <input
                  value={details.upholsteryType}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, upholsteryType: event.target.value }))
                  }
                  placeholder="Tecido, couro, suede..."
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Quantidade de assentos</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={details.seatsQty}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, seatsQty: event.target.value }))
                  }
                  placeholder="Ex.: 3"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Estado geral</span>
                <input
                  value={details.condition}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, condition: event.target.value }))
                  }
                  placeholder="Bom, desgastado..."
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Manchas</span>
                <input
                  value={details.stains}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, stains: event.target.value }))
                  }
                  placeholder="Local e tipo de manchas"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Observações do tecido</span>
                <input
                  value={details.fabricNotes}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, fabricNotes: event.target.value }))
                  }
                  placeholder="Encolhimento, fragilidade..."
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Produtos utilizados</span>
                <input
                  value={details.productsUsed}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, productsUsed: event.target.value }))
                  }
                  placeholder="Shampoo, impermeabilizante..."
                  className={inputCls}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className={labelCls}>Procedimentos realizados</span>
                <textarea
                  value={details.procedures}
                  onChange={(event) =>
                    setDetails((current) => ({ ...current, procedures: event.target.value }))
                  }
                  placeholder="Extração, escovação, secagem..."
                  className={`${inputCls} h-auto min-h-[64px] py-2`}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <label className="block lg:col-span-2">
              <span className={labelCls}>Observações técnicas</span>
              <textarea
                value={technicalNotes}
                onChange={(event) => setTechnicalNotes(event.target.value)}
                placeholder="Informações internas sobre o atendimento..."
                className={`${inputCls} h-auto min-h-[76px] py-2`}
              />
            </label>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-medium text-ink">{formatBRL(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Desconto</span>
                <span className="font-medium text-ink">
                  - {formatBRL(Number.isNaN(discountValue) ? 0 : discountValue)}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Total</span>
                <span className="text-xl font-semibold text-brand-navy">{formatBRL(total)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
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
              className={cn(
                'h-10 px-5 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight',
                'inline-flex items-center gap-2 disabled:opacity-70',
              )}
            >
              {save.isPending && <Loader2 size={16} className="animate-spin" />}
              {workOrder ? 'Salvar alterações' : 'Criar ordem de serviço'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
