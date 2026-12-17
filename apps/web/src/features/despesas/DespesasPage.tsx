import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { StatCard } from '@/components/ui/StatCard';
import { toNumber } from '../ordens-servico/money';
import { PAYMENT_METHOD_LABEL } from '../ordens-servico/status';
import { ExpenseFormModal } from './ExpenseFormModal';
import { EXPENSE_CATEGORIES, type Expense, type ExpensesResponse } from './types';

const inputCls =
  'h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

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

export function DespesasPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(monthEnd());

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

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
    return params;
  }, [from, to]);

  const listQuery = useQuery({
    queryKey: ['expenses', debounced, category, from, to, page],
    queryFn: () => {
      const params = new URLSearchParams(periodParams);
      params.set('page', String(page));
      params.set('pageSize', '10');
      if (debounced) params.set('search', debounced);
      if (category) params.set('category', category);
      return api.get<ExpensesResponse>(`/expenses?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const breakdownQuery = useQuery({
    queryKey: ['expenses-breakdown', from, to],
    queryFn: () => {
      const params = new URLSearchParams(periodParams);
      params.set('pageSize', '1');
      return api.get<ExpensesResponse>(`/expenses?${params.toString()}`);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/expenses/${id}`),
    onSuccess: () => {
      toast.success('Despesa excluída.');
      setDeleteId(null);
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['expenses-breakdown'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
      qc.invalidateQueries({ queryKey: ['finance-cash-flow'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir despesa.'),
  });

  const data = listQuery.data;
  const items = data?.items ?? [];
  const breakdown = breakdownQuery.data;
  const topBreakdown = (breakdown?.byCategory ?? []).slice(0, 6);
  const breakdownMax = topBreakdown[0]?.total ?? 0;
  const average = data && data.total > 0 ? data.totalAmount / data.total : 0;

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Controle os custos do negócio por categoria e período para acompanhar o resultado.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">De</label>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
            <label className="text-xs font-medium text-slate-600">Até</label>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setFrom(monthStart());
                setTo(monthEnd());
                setPage(1);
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
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Mês passado
            </button>
            <button
              onClick={() => {
                setFrom('');
                setTo('');
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Tudo
            </button>
            <button
              onClick={openNew}
              className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-brand-navy text-white text-xs font-medium hover:bg-brand-navyLight"
            >
              <Plus size={16} /> Nova despesa
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard
          label="Total no período"
          value={data ? formatBRL(data.totalAmount) : '—'}
          hint={from || to ? 'Despesas filtradas' : 'Todas as despesas'}
          tone="danger"
        />
        <StatCard
          label="Lançamentos"
          value={data ? String(data.total) : '—'}
          hint="Despesas no filtro atual"
        />
        <StatCard
          label="Ticket médio"
          value={data ? formatBRL(average) : '—'}
          hint="Valor médio por despesa"
        />
        <StatCard
          label="Categorias"
          value={data ? String(data.byCategory.length) : '—'}
          hint="Categorias no filtro atual"
        />
      </div>

      {topBreakdown.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">Despesas por categoria</h2>
              <p className="text-xs text-slate-500">Total do período selecionado</p>
            </div>
            <span className="text-sm font-semibold text-ink">
              {formatBRL(breakdown?.totalAmount ?? 0)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {topBreakdown.map((row) => {
              const percent = breakdownMax > 0 ? Math.round((row.total / breakdownMax) * 100) : 0;
              return (
                <button
                  key={row.category}
                  onClick={() => {
                    setCategory(row.category);
                    setPage(1);
                  }}
                  className="text-left rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-blue/40 hover:bg-brand-blueLight/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-ink truncate">{row.category}</span>
                    <span className="font-semibold text-ink whitespace-nowrap">
                      {formatBRL(row.total)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-blue"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{row.count} lançamento(s)</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por descrição, categoria..."
                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
              />
            </div>
            <div className="flex items-center gap-3">
              <select
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
                className={inputCls}
              >
                <option value="">Todas as categorias</option>
                {EXPENSE_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              {listQuery.isFetching && (
                <Loader2 size={15} className="animate-spin text-slate-400" />
              )}
              {data ? (
                <span className="text-sm text-slate-500 whitespace-nowrap">
                  {data.total} despesa(s)
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {listQuery.isLoading && (
          <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 size={18} className="animate-spin" /> Carregando despesas...
          </div>
        )}

        {listQuery.error && (
          <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
            {(listQuery.error as Error).message || 'Erro ao carregar despesas.'}
          </div>
        )}

        {!listQuery.isLoading && !listQuery.error && items.length === 0 && (
          <div className="py-12 px-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
              <Receipt size={22} />
            </div>
            <p className="font-medium text-ink">Nenhuma despesa encontrada</p>
            <p className="text-sm text-slate-500 mt-1">
              {debounced || category || from || to
                ? 'Tente outra busca, categoria ou período.'
                : 'Registre a primeira despesa para acompanhar seus custos.'}
            </p>
            <button
              onClick={openNew}
              className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
            >
              <Plus size={18} /> Nova despesa
            </button>
          </div>
        )}

        {!listQuery.isLoading && items.length > 0 && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                    <th className="px-4 py-2.5 font-medium">Data</th>
                    <th className="px-4 py-2.5 font-medium">Descrição</th>
                    <th className="px-4 py-2.5 font-medium">Categoria</th>
                    <th className="px-4 py-2.5 font-medium">Pagamento</th>
                    <th className="px-4 py-2.5 font-medium text-right">Valor</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((expense) => (
                    <tr
                      key={expense.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatDate(expense.paidAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink truncate max-w-[280px]">
                          {expense.description}
                        </p>
                        {expense.notes && (
                          <p className="text-xs text-slate-500 truncate max-w-[280px]">
                            {expense.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block text-xs px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600 whitespace-nowrap">
                          {expense.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {expense.method ? PAYMENT_METHOD_LABEL[expense.method] : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-red-600 whitespace-nowrap">
                        {formatBRL(toNumber(expense.amount))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {deleteId === expense.id ? (
                            <>
                              <span className="text-xs text-red-700">Excluir?</span>
                              <button
                                onClick={() => remove.mutate(expense.id)}
                                disabled={remove.isPending}
                                className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
                              >
                                {remove.isPending ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  'Sim'
                                )}
                              </button>
                              <button
                                onClick={() => setDeleteId(null)}
                                className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => openEdit(expense)}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                                aria-label="Editar despesa"
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                onClick={() => setDeleteId(expense.id)}
                                className="p-1.5 rounded-md text-red-500 hover:bg-red-50 hover:text-red-700"
                                aria-label="Excluir despesa"
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {items.map((expense) => (
                <div key={expense.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{expense.description}</p>
                      <p className="text-xs text-slate-500">
                        {formatDate(expense.paidAt)} • {expense.category}
                        {expense.method ? ` • ${PAYMENT_METHOD_LABEL[expense.method]}` : ''}
                      </p>
                    </div>
                    <p className="font-semibold text-red-600 whitespace-nowrap">
                      {formatBRL(toNumber(expense.amount))}
                    </p>
                  </div>
                  {expense.notes && (
                    <p className="text-xs text-slate-500 mt-1 truncate">{expense.notes}</p>
                  )}
                  <div className="flex items-center justify-end gap-2 mt-2">
                    {deleteId === expense.id ? (
                      <>
                        <span className="text-xs text-red-700">Excluir despesa?</span>
                        <button
                          onClick={() => remove.mutate(expense.id)}
                          disabled={remove.isPending}
                          className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
                        >
                          {remove.isPending ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            'Sim'
                          )}
                        </button>
                        <button
                          onClick={() => setDeleteId(null)}
                          className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Não
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => openEdit(expense)}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil size={14} /> Editar
                        </button>
                        <button
                          onClick={() => setDeleteId(expense.id)}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={14} /> Excluir
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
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

      <ExpenseFormModal open={formOpen} onClose={() => setFormOpen(false)} expense={editing} />
    </div>
  );
}
