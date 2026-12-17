import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Loader2,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { StatCard } from '@/components/ui/StatCard';
import { toNumber } from '../ordens-servico/money';
import { PAYMENT_METHOD_LABEL } from '../ordens-servico/status';
import { ReceivableDetailModal } from './ReceivableDetailModal';
import { receivableBadge, RECEIVABLE_FILTERS } from './status';
import type {
  CashFlowResponse,
  FinanceSummary,
  ReceivableFilter,
  ReceivablesResponse,
} from './types';

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function dateInput(date: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthStart() {
  const now = new Date();
  return dateInput(new Date(now.getFullYear(), now.getMonth(), 1));
}

function monthEnd() {
  const now = new Date();
  return dateInput(new Date(now.getFullYear(), now.getMonth() + 1, 0));
}

export function FinanceiroPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<ReceivableFilter>('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(monthEnd());

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const periodParams = useMemo(() => {
    const params = new URLSearchParams();
    if (from) params.set('from', new Date(`${from}T00:00:00`).toISOString());
    if (to) params.set('to', new Date(`${to}T23:59:59`).toISOString());
    return params.toString();
  }, [from, to]);

  const summaryQuery = useQuery({
    queryKey: ['finance-summary', periodParams],
    queryFn: () => api.get<FinanceSummary>(`/finance/summary?${periodParams}`),
  });

  const cashFlowQuery = useQuery({
    queryKey: ['finance-cash-flow', periodParams],
    queryFn: () => api.get<CashFlowResponse>(`/finance/cash-flow?${periodParams}`),
  });

  const receivablesQuery = useQuery({
    queryKey: ['receivables', debounced, status, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '10' });
      if (debounced) params.set('search', debounced);
      if (status !== 'ALL') params.set('status', status);
      return api.get<ReceivablesResponse>(`/finance/receivables?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const data = receivablesQuery.data;
  const items = data?.items ?? [];
  const counts = data?.counts;
  const summary = summaryQuery.data;

  const chartData = (cashFlowQuery.data?.days ?? [])
    .filter((day) => day.received > 0 || day.expenses > 0)
    .map((day) => ({
      label: day.date.slice(8, 10) + '/' + day.date.slice(5, 7),
      recebido: day.received,
      despesas: day.expenses,
    }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Acompanhe as contas a receber, registre recebimentos e visualize o fluxo de caixa.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">De</label>
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
            <label className="text-xs font-medium text-slate-600">Até</label>
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setFrom(monthStart());
                setTo(monthEnd());
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Este mês
            </button>
            <button
              onClick={() => {
                const now = new Date();
                const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                setFrom(dateInput(last));
                setTo(dateInput(new Date(last.getFullYear(), last.getMonth() + 1, 0)));
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Mês passado
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard
          label="Saldo a receber"
          value={summary ? formatBRL(summary.openAmount) : '—'}
          hint={summary ? `${summary.openCount} conta(s) em aberto` : undefined}
          tone="warn"
        />
        <StatCard
          label="Em atraso"
          value={summary ? formatBRL(summary.overdueAmount) : '—'}
          hint={summary ? `${summary.overdueCount} conta(s) vencida(s)` : undefined}
          tone="danger"
        />
        <StatCard
          label="Recebido no período"
          value={summary ? formatBRL(summary.received) : '—'}
          hint={summary ? `${summary.receivedCount} recebimento(s)` : undefined}
          tone="success"
        />
        <StatCard
          label="Saldo do período"
          value={summary ? formatBRL(summary.net) : '—'}
          hint={summary ? `Despesas: ${formatBRL(summary.expenses)}` : undefined}
          tone={summary && summary.net < 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Fluxo de caixa</h2>
              <p className="text-xs text-slate-500">Recebimentos x despesas no período</p>
            </div>
            {cashFlowQuery.data && (
              <div className="text-right text-xs text-slate-500">
                <p>
                  Recebido{' '}
                  <span className="font-semibold text-emerald-700">
                    {formatBRL(cashFlowQuery.data.totalReceived)}
                  </span>
                </p>
                <p>
                  Despesas{' '}
                  <span className="font-semibold text-red-600">
                    {formatBRL(cashFlowQuery.data.totalExpenses)}
                  </span>
                </p>
              </div>
            )}
          </div>
          <div className="h-64">
            {cashFlowQuery.isLoading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 gap-2">
                <Loader2 size={18} className="animate-spin" /> Carregando fluxo...
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-sm text-slate-500">
                <Wallet size={22} className="text-slate-300 mb-2" />
                Nenhum movimento no período selecionado.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    tickFormatter={(value) => `R$${value}`}
                  />
                  <Tooltip
                    formatter={(value: number) => formatBRL(value)}
                    cursor={{ fill: '#F8FAFC' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="recebido" name="Recebido" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="despesas" name="Despesas" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">Por forma de pagamento</h2>
              <p className="text-xs text-slate-500">Recebido no período</p>
            </div>
            <DollarSign size={18} className="text-brand-blue" />
          </div>
          {summary && summary.byMethod.length > 0 ? (
            <div className="space-y-2">
              {summary.byMethod.map((row) => {
                const percent =
                  summary.received > 0 ? Math.round((row.total / summary.received) * 100) : 0;
                return (
                  <div key={row.method} className="rounded-lg border border-slate-200 px-3 py-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-ink">{PAYMENT_METHOD_LABEL[row.method]}</span>
                      <span className="font-semibold text-ink">{formatBRL(row.total)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-blue"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {row.count} recebimento(s) • {percent}%
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              Nenhum recebimento registrado no período.
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por cliente, telefone ou OS..."
                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
              />
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-500">
              {receivablesQuery.isFetching && (
                <Loader2 size={15} className="animate-spin text-slate-400" />
              )}
              {data ? `${data.total} conta(s)` : ' '}
            </div>
          </div>

          <div className="-mx-1 px-1 flex gap-1.5 overflow-x-auto pb-1">
            {RECEIVABLE_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => {
                  setStatus(filter.value);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 h-8 px-3 rounded-full text-xs font-medium border transition-colors',
                  status === filter.value
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50',
                )}
              >
                {filter.label}
                {counts && filter.value !== 'ALL'
                  ? ` (${counts[filter.value as keyof typeof counts] ?? 0})`
                  : ''}
              </button>
            ))}
          </div>
        </div>

        {receivablesQuery.isLoading && (
          <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 size={18} className="animate-spin" /> Carregando contas a receber...
          </div>
        )}

        {receivablesQuery.error && (
          <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
            {(receivablesQuery.error as Error).message || 'Erro ao carregar contas a receber.'}
          </div>
        )}

        {!receivablesQuery.isLoading && !receivablesQuery.error && items.length === 0 && (
          <div className="py-12 px-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
              <Wallet size={22} />
            </div>
            <p className="font-medium text-ink">Nenhuma conta a receber encontrada</p>
            <p className="text-sm text-slate-500 mt-1">
              {debounced || status !== 'ALL'
                ? 'Tente outra busca ou outro filtro.'
                : 'As contas são criadas automaticamente ao emitir uma ordem de serviço.'}
            </p>
          </div>
        )}

        {!receivablesQuery.isLoading && items.length > 0 && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                    <th className="px-4 py-2.5 font-medium">OS</th>
                    <th className="px-4 py-2.5 font-medium">Cliente</th>
                    <th className="px-4 py-2.5 font-medium">Vencimento</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total</th>
                    <th className="px-4 py-2.5 font-medium text-right">Recebido</th>
                    <th className="px-4 py-2.5 font-medium text-right">Saldo</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((receivable) => {
                    const meta = receivableBadge(receivable);
                    const balance = toNumber(receivable.balance);
                    return (
                      <tr
                        key={receivable.id}
                        onClick={() => setSelectedId(receivable.id)}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                          #{String(receivable.workOrder.number).padStart(4, '0')}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink truncate max-w-[220px]">
                            {receivable.customer.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {receivable.customer.phone || receivable.customer.whatsapp || '—'}
                          </p>
                        </td>
                        <td
                          className={cn(
                            'px-4 py-3 whitespace-nowrap',
                            meta.label === 'Em atraso' ? 'text-red-600 font-medium' : 'text-slate-600',
                          )}
                        >
                          {formatDate(receivable.dueDate)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 whitespace-nowrap">
                          {formatBRL(toNumber(receivable.amountTotal))}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700 whitespace-nowrap">
                          {formatBRL(toNumber(receivable.amountPaid))}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink whitespace-nowrap">
                          {formatBRL(balance)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'inline-block text-xs px-2 py-0.5 rounded-full border font-medium whitespace-nowrap',
                              meta.badge,
                            )}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(receivable.id);
                            }}
                            className={cn(
                              'h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap',
                              balance > 0 && receivable.status !== 'CANCELED'
                                ? 'border-brand-blue/40 bg-brand-blueLight text-brand-blue hover:bg-blue-100'
                                : 'border-slate-300 text-slate-600 hover:bg-slate-50',
                            )}
                          >
                            {balance > 0 && receivable.status !== 'CANCELED' ? 'Receber' : 'Detalhes'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {items.map((receivable) => {
                const meta = receivableBadge(receivable);
                const balance = toNumber(receivable.balance);
                return (
                  <button
                    key={receivable.id}
                    onClick={() => setSelectedId(receivable.id)}
                    className="w-full text-left p-4 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        OS #{String(receivable.workOrder.number).padStart(4, '0')}
                      </span>
                      <span
                        className={cn(
                          'text-xs px-2 py-0.5 rounded-full border font-medium',
                          meta.badge,
                        )}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="font-medium text-ink mt-1 truncate">{receivable.customer.name}</p>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-xs text-slate-500">
                        Vence {formatDate(receivable.dueDate)}
                      </p>
                      <p className="text-sm font-semibold text-brand-navy">{formatBRL(balance)}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Página {data.page} de {data.pages}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ChevronLeft size={15} /> Anterior
              </button>
              <button
                onClick={() => setPage((current) => Math.min(data.pages, current + 1))}
                disabled={page >= data.pages}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Próxima <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-brand-blue/20 bg-brand-blueLight/50 px-4 py-3 text-xs text-slate-600">
        <AlertCircle size={15} className="text-brand-blue shrink-0 mt-0.5" />
        <p>
          As contas a receber são geradas automaticamente pelas ordens de serviço. Os recebimentos
          registrados aqui atualizam o saldo da OS e o fluxo de caixa.
        </p>
        <TrendingUp size={15} className="text-emerald-600 shrink-0 mt-0.5 hidden sm:block" />
        <TrendingDown size={15} className="text-red-500 shrink-0 mt-0.5 hidden sm:block" />
      </div>

      {selectedId && (
        <ReceivableDetailModal receivableId={selectedId} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}
