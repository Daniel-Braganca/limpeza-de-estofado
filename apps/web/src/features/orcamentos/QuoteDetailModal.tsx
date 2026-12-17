import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Download,
  Loader2,
  MessageCircle,
  Pencil,
  ThumbsDown,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, apiBlob, saveBlob } from '@/lib/api';
import { openWhatsApp } from '@/lib/whatsapp';
import { cn, formatBRL } from '@/lib/utils';
import { toNumber } from './money';
import { PAYMENT_METHOD_LABEL, QUOTE_STATUS_META } from './status';
import type { Quote, QuoteStatus } from './types';

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function addressOf(quote: Quote) {
  return [
    [quote.customer.street, quote.customer.number].filter(Boolean).join(', '),
    quote.customer.complement,
    quote.customer.neighborhood,
    [quote.customer.city, quote.customer.state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' • ');
}

export function QuoteDetailModal({
  quote,
  onClose,
  onEdit,
  onDeleted,
}: {
  quote: Quote;
  onClose: () => void;
  onEdit: (quote: Quote) => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState(false);
  const meta = QUOTE_STATUS_META[quote.status];

  const invalidate = () => qc.invalidateQueries({ queryKey: ['quotes'] });

  const changeStatus = useMutation({
    mutationFn: (status: QuoteStatus) =>
      api.patch<Quote>(`/quotes/${quote.id}/status`, { status }),
    onSuccess: (_data, status) => {
      toast.success(`Orçamento marcado como ${QUOTE_STATUS_META[status].label.toLowerCase()}.`);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao alterar status.'),
  });

  const downloadPdf = useMutation({
    mutationFn: () => apiBlob(`/quotes/${quote.id}/pdf`),
    onSuccess: (blob) => {
      saveBlob(blob, `orcamento-${String(quote.code).padStart(4, '0')}.pdf`);
      toast.success('PDF do orçamento gerado.');
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao gerar PDF.'),
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/quotes/${quote.id}`),
    onSuccess: () => {
      toast.success('Orçamento excluído.');
      invalidate();
      onDeleted();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir orçamento.'),
  });

  const busy = changeStatus.isPending || downloadPdf.isPending || remove.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between rounded-t-2xl">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-ink">
                Orçamento #{String(quote.code).padStart(4, '0')}
              </h2>
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', meta.badge)}>
                {meta.label}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              Emitido em {formatDate(quote.issuedAt)} • Validade {formatDate(quote.validUntil)}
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

        <div className="p-5 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="font-semibold text-ink">{quote.customer.name}</p>
            <p className="text-sm text-slate-600 mt-0.5">
              {[quote.customer.phone, quote.customer.whatsapp && `WhatsApp ${quote.customer.whatsapp}`]
                .filter(Boolean)
                .join(' • ') || 'Sem telefone cadastrado'}
            </p>
            {quote.customer.email && (
              <p className="text-sm text-slate-600">{quote.customer.email}</p>
            )}
            {addressOf(quote) && (
              <p className="text-xs text-slate-500 mt-1">{addressOf(quote)}</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="hidden sm:grid grid-cols-12 gap-2 bg-brand-navy text-white px-3 py-2 text-[11px] font-medium uppercase tracking-wide">
              <span className="col-span-6">Descrição</span>
              <span className="col-span-2 text-right">Qtd.</span>
              <span className="col-span-2 text-right">Unitário</span>
              <span className="col-span-2 text-right">Total</span>
            </div>
            {quote.items.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-12 gap-2 px-3 py-2.5 border-b border-slate-100 last:border-0 text-sm"
              >
                <div className="col-span-12 sm:col-span-6">
                  <p className="font-medium text-ink">{item.description}</p>
                  {item.upholsteryType && (
                    <p className="text-xs text-slate-500">{item.upholsteryType}</p>
                  )}
                </div>
                <div className="col-span-3 sm:col-span-2 sm:text-right text-slate-600">
                  <span className="sm:hidden text-xs text-slate-400">Qtd. </span>
                  {item.quantity}
                </div>
                <div className="col-span-3 sm:col-span-2 sm:text-right text-slate-600">
                  <span className="sm:hidden text-xs text-slate-400">Unit. </span>
                  {formatBRL(toNumber(item.unitPrice))}
                </div>
                <div className="col-span-6 sm:col-span-2 text-right font-medium text-ink">
                  {formatBRL(toNumber(item.total))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:justify-between gap-4">
            <div className="text-sm text-slate-600 space-y-1">
              {quote.expectedPaymentMethod && (
                <p>
                  <span className="text-slate-500">Pagamento previsto: </span>
                  {PAYMENT_METHOD_LABEL[quote.expectedPaymentMethod]}
                </p>
              )}
              {quote.notes && (
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-2">
                    Observações
                  </p>
                  <p className="whitespace-pre-wrap">{quote.notes}</p>
                </div>
              )}
            </div>

            <div className="w-full sm:w-64 shrink-0 space-y-1.5">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span>{formatBRL(toNumber(quote.subtotal))}</span>
              </div>
              {toNumber(quote.discount) > 0 && (
                <div className="flex justify-between text-sm text-slate-600">
                  <span>Desconto</span>
                  <span>- {formatBRL(toNumber(quote.discount))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="font-medium text-slate-700">Total</span>
                <span className="text-lg font-semibold text-brand-navy">
                  {formatBRL(toNumber(quote.total))}
                </span>
              </div>
            </div>
          </div>

          {quote.terms && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                Termos e condições
              </p>
              <p className="text-sm text-slate-600 whitespace-pre-wrap mt-1">{quote.terms}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            {quote.status === 'DRAFT' && (
              <button
                onClick={() => changeStatus.mutate('SENT')}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-60"
              >
                <Check size={16} /> Marcar como enviado
              </button>
            )}
            {quote.status === 'SENT' && (
              <button
                onClick={() => changeStatus.mutate('WAITING_APPROVAL')}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-60"
              >
                <Loader2 size={16} className={changeStatus.isPending ? 'animate-spin' : 'hidden'} />
                <Check size={16} className={changeStatus.isPending ? 'hidden' : ''} />
                Aguardando aprovação
              </button>
            )}
            {(quote.status === 'WAITING_APPROVAL' || quote.status === 'SENT') && (
              <>
                <button
                  onClick={() => changeStatus.mutate('APPROVED')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Check size={16} /> Aprovar
                </button>
                <button
                  onClick={() => changeStatus.mutate('REJECTED')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-medium hover:bg-red-100 disabled:opacity-60"
                >
                  <ThumbsDown size={16} /> Recusar
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => openWhatsApp('QUOTE', quote.id)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-green-200 bg-green-50 text-green-700 text-sm font-medium hover:bg-green-100"
            >
              <MessageCircle size={16} /> WhatsApp
            </button>
            <button
              onClick={() => downloadPdf.mutate()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              {downloadPdf.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}
              Baixar PDF
            </button>
            <button
              onClick={() => onEdit(quote)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              <Pencil size={16} /> Editar
            </button>
            <button
              onClick={() => setPendingDelete(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 disabled:opacity-60 sm:ml-auto"
            >
              <Trash2 size={16} /> Excluir
            </button>
          </div>

          {pendingDelete && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">
                Excluir definitivamente o orçamento #{String(quote.code).padStart(4, '0')}?
              </p>
              <p className="text-xs text-red-700 mt-1">
                Esta ação não pode ser desfeita. Orçamentos vinculados a uma OS não podem ser
                excluídos.
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={() => remove.mutate()}
                  disabled={remove.isPending}
                  className="h-8 px-3 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {remove.isPending && <Loader2 size={14} className="animate-spin" />}
                  Sim, excluir
                </button>
                <button
                  onClick={() => setPendingDelete(false)}
                  disabled={remove.isPending}
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
