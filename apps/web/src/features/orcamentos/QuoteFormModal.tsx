import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { moneyInput, parseMoney, toNumber } from './money';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, QUOTE_STATUSES, QUOTE_STATUS_META } from './status';
import type {
  CustomerSearchResponse,
  PaymentMethod,
  Quote,
  QuoteCustomer,
  QuoteStatus,
  Service,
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
    key: `item-${Date.now()}-${itemSeq}`,
    serviceId: '',
    description: '',
    upholsteryType: '',
    quantity: '1',
    unitPrice: '',
  };
}

function draftFromQuote(quote: Quote): DraftItem[] {
  if (!quote.items.length) return [newItem()];
  return quote.items.map((item) => {
    itemSeq += 1;
    return {
      key: `item-${Date.now()}-${itemSeq}`,
      serviceId: item.serviceId || '',
      description: item.description,
      upholsteryType: item.upholsteryType || '',
      quantity: String(item.quantity),
      unitPrice: moneyInput(item.unitPrice),
    };
  });
}

function dateInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function defaultValidity() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return dateInput(date.toISOString());
}

export function QuoteFormModal({
  open,
  onClose,
  quote,
}: {
  open: boolean;
  onClose: () => void;
  quote: Quote | null;
}) {
  const qc = useQueryClient();

  const [customerId, setCustomerId] = useState('');
  const [customer, setCustomer] = useState<QuoteCustomer | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [showResults, setShowResults] = useState(false);

  const [status, setStatus] = useState<QuoteStatus>('DRAFT');
  const [validUntil, setValidUntil] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [items, setItems] = useState<DraftItem[]>([newItem()]);

  useEffect(() => {
    if (!open) return;
    if (quote) {
      setCustomerId(quote.customerId);
      setCustomer(quote.customer);
      setQuery(quote.customer.name);
      setStatus(quote.status);
      setValidUntil(dateInput(quote.validUntil));
      setPaymentMethod(quote.expectedPaymentMethod || '');
      setDiscount(Number(quote.discount) > 0 ? moneyInput(quote.discount) : '');
      setNotes(quote.notes || '');
      setTerms(quote.terms || '');
      setItems(draftFromQuote(quote));
    } else {
      setCustomerId('');
      setCustomer(null);
      setQuery('');
      setStatus('DRAFT');
      setValidUntil(defaultValidity());
      setPaymentMethod('');
      setDiscount('');
      setNotes('');
      setTerms('');
      setItems([newItem()]);
    }
    setShowResults(false);
  }, [open, quote]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: results, isFetching } = useQuery({
    queryKey: ['quote-customer-search', debounced],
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

  const subtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const qty = Number(item.quantity) || 0;
        const price = parseMoney(item.unitPrice) ?? 0;
        if (Number.isNaN(price)) return sum;
        return sum + qty * price;
      }, 0),
    [items],
  );
  const discountValue = parseMoney(discount) ?? 0;
  const total = Math.max(0, subtotal - (Number.isNaN(discountValue) ? 0 : discountValue));

  const save = useMutation({
    mutationFn: async () => {
      if (!customerId) throw new Error('Selecione o cliente do orçamento.');

      const cleanItems = items
        .map((item) => {
          const description = item.description.trim();
          const quantity = Number(item.quantity);
          const unitPrice = parseMoney(item.unitPrice);
          return { ...item, description, quantity, unitPrice };
        })
        .filter((item) => item.description.length > 0);

      if (!cleanItems.length) throw new Error('Adicione pelo menos um item ao orçamento.');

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

      const payload = {
        customerId,
        status,
        validUntil: validUntil ? new Date(`${validUntil}T12:00:00`).toISOString() : null,
        expectedPaymentMethod: paymentMethod || null,
        discount: parsedDiscount ?? 0,
        notes: notes.trim() || null,
        terms: terms.trim() || null,
        items: cleanItems.map((item) => ({
          serviceId: item.serviceId || null,
          description: item.description,
          upholsteryType: item.upholsteryType.trim() || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      };

      if (quote) return api.patch<Quote>(`/quotes/${quote.id}`, payload);
      return api.post<Quote>('/quotes', payload);
    },
    onSuccess: () => {
      toast.success(quote ? 'Orçamento atualizado.' : 'Orçamento criado.');
      qc.invalidateQueries({ queryKey: ['quotes'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar orçamento.'),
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
              {quote ? `Editar orçamento #${String(quote.code).padStart(4, '0')}` : 'Novo orçamento'}
            </h2>
            <p className="text-sm text-slate-500">
              Monte os itens, defina valores e gere o PDF para enviar ao cliente.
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
                {[customer.phone || customer.whatsapp, customer.email, customer.city]
                  .filter(Boolean)
                  .join(' • ') || 'Cliente sem contato cadastrado.'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <label className="block">
              <span className={labelCls}>Validade</span>
              <input
                type="date"
                value={validUntil}
                onChange={(event) => setValidUntil(event.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as QuoteStatus)}
                className={inputCls}
              >
                {QUOTE_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {QUOTE_STATUS_META[value].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block col-span-2 sm:col-span-2">
              <span className={labelCls}>Forma de pagamento prevista</span>
              <select
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(event.target.value as PaymentMethod | '')
                }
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
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-700">Itens do orçamento *</span>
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
                const lineTotal = Number.isNaN(price ?? 0) ? 0 : qty * (price ?? 0);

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

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <label className="block">
                <span className={labelCls}>Observações para o cliente</span>
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Condições específicas, prazo de execução..."
                  className={`${inputCls} h-auto min-h-[76px] py-2`}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Termos e condições</span>
                <textarea
                  value={terms}
                  onChange={(event) => setTerms(event.target.value)}
                  placeholder="Validade do orçamento, garantias, formas de pagamento..."
                  className={`${inputCls} h-auto min-h-[76px] py-2`}
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-medium text-ink">{formatBRL(subtotal)}</span>
              </div>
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
              {quote ? 'Salvar alterações' : 'Criar orçamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
