import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { toNumber } from '../orcamentos/money';
import { ServiceFormModal } from './ServiceFormModal';
import type { ServiceItem } from './types';

export function ServicosPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['services-catalog'],
    queryFn: () => api.get<ServiceItem[]>('/services?includeInactive=true'),
  });

  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = data ?? [];
    if (!term) return list;
    return list.filter((service) =>
      [service.name, service.category, service.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [data, search]);

  const toggle = useMutation({
    mutationFn: (service: ServiceItem) =>
      api.patch<ServiceItem>(`/services/${service.id}`, { active: !service.active }),
    onSuccess: (_data, service) => {
      toast.success(service.active ? 'Serviço desativado.' : 'Serviço reativado.');
      qc.invalidateQueries({ queryKey: ['services-catalog'] });
      qc.invalidateQueries({ queryKey: ['services'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao atualizar serviço.'),
  });

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const activeCount = (data ?? []).filter((service) => service.active).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Tabela de serviços e preços usada em orçamentos, OS e agenda.
        </p>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
        >
          <Plus size={18} /> Novo serviço
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card px-4 py-3">
          <p className="text-xs text-slate-500">Serviços ativos</p>
          <p className="text-xl font-semibold text-ink mt-1">{activeCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card px-4 py-3">
          <p className="text-xs text-slate-500">Total no catálogo</p>
          <p className="text-xl font-semibold text-ink mt-1">{data?.length ?? '—'}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card px-4 py-3 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-500">Ticket médio</p>
          <p className="text-xl font-semibold text-ink mt-1">
            {data && data.length
              ? formatBRL(
                  data.reduce((sum, service) => sum + toNumber(service.basePrice), 0) /
                    data.length,
                )
              : '—'}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
        <div className="p-4 border-b border-slate-100">
          <div className="relative w-full sm:max-w-sm">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar serviço por nome ou categoria..."
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
          </div>
        </div>

        {isLoading && (
          <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 size={18} className="animate-spin" /> Carregando serviços...
          </div>
        )}

        {error && (
          <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
            {(error as Error).message || 'Erro ao carregar serviços.'}
          </div>
        )}

        {!isLoading && !error && items.length === 0 && (
          <div className="py-12 px-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
              <Sparkles size={22} />
            </div>
            <p className="font-medium text-ink">Nenhum serviço encontrado</p>
            <p className="text-sm text-slate-500 mt-1">
              {search ? 'Tente outra busca.' : 'Cadastre os serviços que você oferece.'}
            </p>
          </div>
        )}

        {!isLoading && items.length > 0 && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                    <th className="px-4 py-2.5 font-medium">Serviço</th>
                    <th className="px-4 py-2.5 font-medium">Categoria</th>
                    <th className="px-4 py-2.5 font-medium text-right">Preço base</th>
                    <th className="px-4 py-2.5 font-medium text-center">Ordem</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((service) => (
                    <tr
                      key={service.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{service.name}</p>
                        {service.description && (
                          <p className="text-xs text-slate-500 truncate max-w-[320px]">
                            {service.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{service.category || '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-ink whitespace-nowrap">
                        {formatBRL(toNumber(service.basePrice))}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-600">{service.sortOrder}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-block text-xs px-2 py-0.5 rounded-full border font-medium',
                            service.active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200',
                          )}
                        >
                          {service.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => toggle.mutate(service)}
                            disabled={toggle.isPending}
                            className={cn(
                              'h-8 px-2.5 rounded-lg border text-xs font-medium disabled:opacity-60',
                              service.active
                                ? 'border-red-200 text-red-600 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50',
                            )}
                          >
                            {service.active ? 'Desativar' : 'Reativar'}
                          </button>
                          <button
                            onClick={() => {
                              setEditing(service);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                            aria-label="Editar serviço"
                          >
                            <Pencil size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {items.map((service) => (
                <div key={service.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{service.name}</p>
                      <p className="text-xs text-slate-500">
                        {[service.category, `Ordem ${service.sortOrder}`]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs px-2 py-0.5 rounded-full border font-medium shrink-0',
                        service.active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200',
                      )}
                    >
                      {service.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-sm font-semibold text-brand-navy">
                      {formatBRL(toNumber(service.basePrice))}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggle.mutate(service)}
                        disabled={toggle.isPending}
                        className={cn(
                          'h-8 px-2.5 rounded-lg border text-xs font-medium disabled:opacity-60',
                          service.active
                            ? 'border-red-200 text-red-600 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50',
                        )}
                      >
                        {service.active ? 'Desativar' : 'Reativar'}
                      </button>
                      <button
                        onClick={() => {
                          setEditing(service);
                          setFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil size={14} /> Editar
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <ServiceFormModal open={formOpen} onClose={() => setFormOpen(false)} service={editing} />
    </div>
  );
}
