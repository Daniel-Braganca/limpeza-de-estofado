import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Loader2,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { WorkOrderDetailModal } from './WorkOrderDetailModal';
import { WorkOrderFormModal } from './WorkOrderFormModal';
import { toNumber } from './money';
import { WORK_ORDER_STATUS_META, WORK_ORDER_STATUSES } from './status';
import type { WorkOrder, WorkOrdersResponse, WorkOrderStatus } from './types';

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

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-card px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold text-ink mt-1">{value}</p>
    </div>
  );
}

export function OrdensServicoPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<WorkOrderStatus | 'ALL'>('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkOrder | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['work-orders', debounced, status, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '10',
      });
      if (debounced) params.set('search', debounced);
      if (status !== 'ALL') params.set('status', status);
      return api.get<WorkOrdersResponse>(`/work-orders?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const items = data?.items ?? [];
  const selected = useMemo(
    () => items.find((workOrder) => workOrder.id === selectedId) ?? null,
    [items, selectedId],
  );

  useEffect(() => {
    if (selectedId && !isFetching && data && !selected) setSelectedId(null);
  }, [selectedId, selected, isFetching, data]);

  const counts = data?.counts;

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (workOrder: WorkOrder) => {
    setSelectedId(null);
    setEditing(workOrder);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Acompanhe a execução dos serviços, registre detalhes técnicos e gere o comprovante.
        </p>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
        >
          <Plus size={18} /> Nova ordem de serviço
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile label="Abertas" value={counts ? String(counts.OPEN) : '—'} />
        <StatTile label="Agendadas" value={counts ? String(counts.SCHEDULED) : '—'} />
        <StatTile label="Em execução" value={counts ? String(counts.IN_PROGRESS) : '—'} />
        <StatTile label="Concluídas" value={counts ? String(counts.DONE) : '—'} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por cliente, telefone ou número..."
                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
              />
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-500">
              {isFetching && <Loader2 size={15} className="animate-spin text-slate-400" />}
              {data ? `${data.total} OS • ${formatBRL(data.totalValue)}` : ' '}
            </div>
          </div>

          <div className="-mx-1 px-1 flex gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => {
                setStatus('ALL');
                setPage(1);
              }}
              className={cn(
                'shrink-0 h-8 px-3 rounded-full text-xs font-medium border transition-colors',
                status === 'ALL'
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50',
              )}
            >
              Todas
            </button>
            {WORK_ORDER_STATUSES.map((value) => (
              <button
                key={value}
                onClick={() => {
                  setStatus(value);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 h-8 px-3 rounded-full text-xs font-medium border transition-colors',
                  status === value
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50',
                )}
              >
                {WORK_ORDER_STATUS_META[value].label}
                {counts ? ` (${counts[value]})` : ''}
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 size={18} className="animate-spin" /> Carregando ordens de serviço...
          </div>
        )}

        {error && (
          <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
            {(error as Error).message || 'Erro ao carregar ordens de serviço.'}
          </div>
        )}

        {!isLoading && !error && items.length === 0 && (
          <div className="py-12 px-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
              <ClipboardList size={22} />
            </div>
            <p className="font-medium text-ink">Nenhuma ordem de serviço encontrada</p>
            <p className="text-sm text-slate-500 mt-1">
              {debounced || status !== 'ALL'
                ? 'Tente outra busca ou outro filtro de status.'
                : 'Crie a primeira OS a partir de um orçamento ou agendamento.'}
            </p>
            {!debounced && status === 'ALL' && (
              <button
                onClick={openNew}
                className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
              >
                <Plus size={18} /> Nova ordem de serviço
              </button>
            )}
          </div>
        )}

        {!isLoading && items.length > 0 && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                    <th className="px-4 py-2.5 font-medium">Nº</th>
                    <th className="px-4 py-2.5 font-medium">Cliente</th>
                    <th className="px-4 py-2.5 font-medium">Agendado</th>
                    <th className="px-4 py-2.5 font-medium">Origem</th>
                    <th className="px-4 py-2.5 font-medium text-center">Itens</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((workOrder) => {
                    const meta = WORK_ORDER_STATUS_META[workOrder.status];
                    return (
                      <tr
                        key={workOrder.id}
                        onClick={() => setSelectedId(workOrder.id)}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                          #{String(workOrder.number).padStart(4, '0')}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink truncate max-w-[220px]">
                            {workOrder.customer.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {workOrder.customer.phone || workOrder.customer.whatsapp || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatDateTime(workOrder.scheduledAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap text-xs">
                          {workOrder.quote
                            ? `Orçamento #${String(workOrder.quote.code).padStart(4, '0')}`
                            : workOrder.appointment
                              ? 'Agendamento'
                              : 'Manual'}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-600">
                          {workOrder.items.length}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink whitespace-nowrap">
                          {formatBRL(toNumber(workOrder.total))}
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
                              openEdit(workOrder);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                            aria-label="Editar ordem de serviço"
                          >
                            <Pencil size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {items.map((workOrder) => {
                const meta = WORK_ORDER_STATUS_META[workOrder.status];
                return (
                  <button
                    key={workOrder.id}
                    onClick={() => setSelectedId(workOrder.id)}
                    className="w-full text-left p-4 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        OS #{String(workOrder.number).padStart(4, '0')}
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
                    <p className="font-medium text-ink mt-1 truncate">{workOrder.customer.name}</p>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-xs text-slate-500">
                        {formatDateTime(workOrder.scheduledAt)} • {workOrder.items.length} item(ns)
                      </p>
                      <p className="text-sm font-semibold text-brand-navy">
                        {formatBRL(toNumber(workOrder.total))}
                      </p>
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

      <WorkOrderFormModal open={formOpen} onClose={() => setFormOpen(false)} workOrder={editing} />

      {selected && (
        <WorkOrderDetailModal
          workOrder={selected}
          onClose={() => setSelectedId(null)}
          onEdit={openEdit}
          onDeleted={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
