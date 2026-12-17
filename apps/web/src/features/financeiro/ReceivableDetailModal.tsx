import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarClock,
  Check,
  DollarSign,
  Loader2,
  MessageCircle,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { openWhatsApp } from '@/lib/whatsapp';
import { cn, formatBRL } from '@/lib/utils';
import { moneyInput, parseMoney, toNumber } from '../ordens-servico/money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, WORK_ORDER_STATUS_META } from '../ordens-servico/status';
import type { PaymentMethod } from '../ordens-servico/types';
import { receivableBadge } from './status';
import type { Receivable } from './types';

function dateInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function todayInput() {
  return dateInput(new Date().toISOString());
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export function ReceivableDetailModal({
  receivableId,
  onClose,
}: {
  receivableId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['receivable', receivableId],
    queryFn: () => api.get<Receivable>(`/finance/receivables/${receivableId}`),
  });

  const [dueDate, setDueDate] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [paidDate, setPaidDate] = useState(todayInput());
  const [notes, setNotes] = useState('');
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setDueDate(dateInput(data.dueDate));
    setAmount(Number(data.balance) > 0 ? moneyInput(data.balance) : '');
    setMethod(data.workOrder.paymentMethod ?? 'PIX');
  }, [data?.id, data?.dueDate, data?.balance, data?.workOrder.paymentMethod]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['receivable', receivableId] });
    qc.invalidateQueries({ queryKey: ['receivables'] });
    qc.invalidateQueries({ queryKey: ['finance-summary'] });
    qc.invalidateQueries({ queryKey: ['finance-cash-flow'] });
    qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    qc.invalidateQueries({ queryKey: ['work-orders'] });
  };

  const saveDueDate = useMutation({
    mutationFn: () =>
      api.patch<Receivable>(`/finance/receivables/${receivableId}`, {
        dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : null,
      }),
    onSuccess: () => {
      toast.success('Vencimento atualizado.');
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao atualizar vencimento.'),
  });

  const addPayment = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error('Conta a receber não carregada.');
      const parsed = parseMoney(amount);
      if (parsed === undefined || Number.isNaN(parsed) || parsed <= 0) {
        throw new Error('Informe um valor de recebimento válido.');
      }
      if (parsed > toNumber(data.balance) + 0.001) {
        throw new Error('O valor recebido não pode ser maior que o saldo devedor.');
      }
      if (!paidDate) throw new Error('Informe a data do recebimento.');

      return api.post<Receivable>(`/finance/receivables/${receivableId}/payments`, {
        amount: parsed,
        method,
        paidAt: new Date(`${paidDate}T12:00:00`).toISOString(),
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      toast.success('Recebimento registrado.');
      setNotes('');
      setDeletePaymentId(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao registrar recebimento.'),
  });

  const removePayment = useMutation({
    mutationFn: (id: string) => api.del(`/finance/payments/${id}`),
    onSuccess: () => {
      toast.success('Recebimento excluído e saldo recalculado.');
      setDeletePaymentId(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir recebimento.'),
  });

  const busy = saveDueDate.isPending || addPayment.isPending || removePayment.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between rounded-t-2xl">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-ink">Conta a receber</h2>
              {data && (
                <span
                  className={cn(
                    'text-xs px-2 py-0.5 rounded-full border font-medium',
                    receivableBadge(data).badge,
                  )}
                >
                  {receivableBadge(data).label}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {data
                ? `OS #${String(data.workOrder.number).padStart(4, '0')} • ${
                    WORK_ORDER_STATUS_META[data.workOrder.status].label
                  }`
                : 'Carregando informações...'}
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

        {isLoading && (
          <div className="py-14 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 size={18} className="animate-spin" /> Carregando conta...
          </div>
        )}

        {error && (
          <div className="m-5 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
            {(error as Error).message || 'Erro ao carregar a conta a receber.'}
          </div>
        )}

        {data && (
          <div className="p-5 space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{data.customer.name}</p>
                <p className="text-sm text-slate-600 mt-0.5">
                  {[data.customer.phone, data.customer.whatsapp && `WhatsApp ${data.customer.whatsapp}`]
                    .filter(Boolean)
                    .join(' • ') || 'Sem telefone cadastrado'}
                </p>
                {data.customer.email && (
                  <p className="text-sm text-slate-600">{data.customer.email}</p>
                )}
                <p className="text-xs text-slate-500 mt-1">
                  OS emitida em {formatDate(data.workOrder.createdAt)}
                  {data.workOrder.executedAt &&
                    ` • executada em ${formatDate(data.workOrder.executedAt)}`}
                </p>
              </div>
              {toNumber(data.balance) > 0 && (
                <button
                  type="button"
                  onClick={() => openWhatsApp('RECEIVABLE', data.id)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-green-200 bg-green-50 text-green-700 text-sm font-medium hover:bg-green-100 shrink-0"
                >
                  <MessageCircle size={16} /> Cobrar no WhatsApp
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-xs text-slate-500">Total</p>
                <p className="font-semibold text-ink mt-0.5">
                  {formatBRL(toNumber(data.amountTotal))}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-xs text-slate-500">Recebido</p>
                <p className="font-semibold text-emerald-700 mt-0.5">
                  {formatBRL(toNumber(data.amountPaid))}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-xs text-slate-500">Saldo</p>
                <p
                  className={cn(
                    'font-semibold mt-0.5',
                    toNumber(data.balance) > 0 ? 'text-amber-700' : 'text-emerald-700',
                  )}
                >
                  {formatBRL(toNumber(data.balance))}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <label className="block flex-1">
                  <span className="block text-xs font-medium text-slate-600 mb-1 flex items-center gap-1.5">
                    <CalendarClock size={14} /> Vencimento
                  </span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                  />
                </label>
                <button
                  onClick={() => saveDueDate.mutate()}
                  disabled={busy || dateInput(data.dueDate) === dueDate}
                  className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {saveDueDate.isPending ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Check size={15} />
                  )}
                  Salvar vencimento
                </button>
              </div>
              {!data.dueDate && (
                <p className="text-xs text-slate-500 mt-2">
                  Defina um vencimento para acompanhar atrasos.
                </p>
              )}
            </div>

            {toNumber(data.balance) > 0 && data.status !== 'CANCELED' && (
              <div className="rounded-xl border border-brand-blue/30 bg-brand-blueLight/40 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <DollarSign size={16} className="text-brand-blue" />
                  <h3 className="text-sm font-semibold text-brand-navy">Registrar recebimento</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Valor recebido (R$)
                    </span>
                    <input
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      inputMode="decimal"
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Forma de pagamento
                    </span>
                    <select
                      value={method}
                      onChange={(event) => setMethod(event.target.value as PaymentMethod)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                    >
                      {PAYMENT_METHODS.map((value) => (
                        <option key={value} value={value}>
                          {PAYMENT_METHOD_LABEL[value]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Data do recebimento
                    </span>
                    <input
                      type="date"
                      value={paidDate}
                      onChange={(event) => setPaidDate(event.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Observação
                    </span>
                    <input
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Opcional"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                    />
                  </label>
                </div>
                <button
                  onClick={() => addPayment.mutate()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-60"
                >
                  {addPayment.isPending ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <DollarSign size={16} />
                  )}
                  Registrar recebimento
                </button>
              </div>
            )}

            {data.status === 'PAID' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-2 text-sm text-emerald-800">
                <Check size={18} /> Conta totalmente recebida.
              </div>
            )}

            {data.status === 'CANCELED' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center gap-2 text-sm text-slate-600">
                <AlertCircle size={18} /> Esta conta foi cancelada junto com a ordem de serviço.
              </div>
            )}

            <div>
              <div className="flex items-center gap-2 mb-2">
                <Receipt size={16} className="text-slate-500" />
                <h3 className="text-sm font-semibold text-ink">Histórico de recebimentos</h3>
              </div>

              {data.payments.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">
                  Nenhum recebimento registrado até o momento.
                </p>
              ) : (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  {data.payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2.5 border-b border-slate-100 last:border-0 text-sm"
                    >
                      <div className="flex-1">
                        <p className="font-medium text-ink">
                          {formatBRL(toNumber(payment.amount))}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            • {PAYMENT_METHOD_LABEL[payment.method]}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(payment.paidAt)}
                          {payment.notes ? ` • ${payment.notes}` : ''}
                        </p>
                      </div>
                      {deletePaymentId === payment.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-red-700">Excluir recebimento?</span>
                          <button
                            onClick={() => removePayment.mutate(payment.id)}
                            disabled={removePayment.isPending}
                            className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
                          >
                            {removePayment.isPending ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              'Sim'
                            )}
                          </button>
                          <button
                            onClick={() => setDeletePaymentId(null)}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeletePaymentId(payment.id)}
                          disabled={busy}
                          className="self-start sm:self-auto p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                          aria-label="Excluir recebimento"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
