import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { moneyInput, parseMoney } from '../orcamentos/money';
import type { ServiceItem } from './types';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const labelCls = 'block text-xs font-medium text-slate-600 mb-1';

export function ServiceFormModal({
  open,
  onClose,
  service,
}: {
  open: boolean;
  onClose: () => void;
  service: ServiceItem | null;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    setName(service?.name || '');
    setCategory(service?.category || '');
    setBasePrice(service ? moneyInput(service.basePrice) : '');
    setDescription(service?.description || '');
    setSortOrder(String(service?.sortOrder ?? 0));
    setActive(service?.active ?? true);
  }, [open, service]);

  const save = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error('Informe o nome do serviço.');
      const price = parseMoney(basePrice);
      if (price === undefined || Number.isNaN(price) || price < 0) {
        throw new Error('Informe um preço base válido.');
      }
      const payload = {
        name: trimmedName,
        category: category.trim() || null,
        basePrice: price,
        description: description.trim() || null,
        sortOrder: Number(sortOrder) || 0,
        active,
      };
      if (service) return api.patch<ServiceItem>(`/services/${service.id}`, payload);
      return api.post<ServiceItem>('/services', payload);
    },
    onSuccess: () => {
      toast.success(service ? 'Serviço atualizado.' : 'Serviço criado.');
      qc.invalidateQueries({ queryKey: ['services-catalog'] });
      qc.invalidateQueries({ queryKey: ['services'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar serviço.'),
  });

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {service ? 'Editar serviço' : 'Novo serviço'}
            </h2>
            <p className="text-sm text-slate-500">
              O catálogo preenche automaticamente descrição e preço em orçamentos e OS.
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
          <label className="block">
            <span className={labelCls}>Nome do serviço *</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Higienização de sofá 3 lugares"
              className={inputCls}
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Categoria</span>
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="Sofá, colchão..."
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Preço base (R$) *</span>
              <input
                value={basePrice}
                onChange={(event) => setBasePrice(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                className={inputCls}
              />
            </label>
          </div>

          <label className="block">
            <span className={labelCls}>Descrição</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="O que está incluso no serviço..."
              className={`${inputCls} h-auto min-h-[76px] py-2`}
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Ordem de exibição</span>
              <input
                type="number"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex items-center gap-2 mt-5">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-blue/30"
              />
              <span className="text-sm text-slate-700">Serviço ativo</span>
            </label>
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
              {service ? 'Salvar alterações' : 'Criar serviço'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
