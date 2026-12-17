import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { moneyInput, parseMoney } from '../ordens-servico/money';
import { parseQty, qtyInput } from './numbers';
import type { Product } from './types';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const labelCls = 'block text-xs font-medium text-slate-600 mb-1';

const UNITS = ['L', 'ml', 'kg', 'g', 'un', 'par', 'cx', 'galão'];

export function ProductFormModal({
  open,
  onClose,
  product,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  categories: string[];
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('');
  const [supplier, setSupplier] = useState('');
  const [minStock, setMinStock] = useState('0');
  const [stockQty, setStockQty] = useState('0');
  const [cost, setCost] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    setName(product?.name || '');
    setCategory(product?.category || '');
    setUnit(product?.unit || '');
    setSupplier(product?.supplier || '');
    setMinStock(product ? qtyInput(product.minStock) : '0');
    setStockQty(product ? qtyInput(product.stockQty) : '0');
    setCost(product?.cost != null ? moneyInput(product.cost) : '');
    setDescription(product?.description || '');
    setActive(product?.active ?? true);
  }, [open, product]);

  const save = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (!trimmed) throw new Error('Informe o nome do produto.');

      const min = parseQty(minStock);
      if (min === undefined || min < 0) {
        throw new Error('Informe um estoque mínimo válido.');
      }

      const parsedCost = parseMoney(cost);
      if (parsedCost !== undefined && (Number.isNaN(parsedCost) || parsedCost < 0)) {
        throw new Error('Informe um custo unitário válido.');
      }

      const payload: Record<string, unknown> = {
        name: trimmed,
        category: category.trim() || null,
        unit: unit.trim() || null,
        supplier: supplier.trim() || null,
        minStock: min,
        cost: parsedCost === undefined ? null : parsedCost,
        description: description.trim() || null,
        active,
      };

      if (!product) {
        const initial = parseQty(stockQty);
        if (initial === undefined || initial < 0) {
          throw new Error('Informe uma quantidade inicial válida.');
        }
        payload.stockQty = initial;
        return api.post<Product>('/products', payload);
      }

      return api.patch<Product>(`/products/${product.id}`, payload);
    },
    onSuccess: () => {
      toast.success(product ? 'Produto atualizado.' : 'Produto cadastrado.');
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['stock-movements'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar produto.'),
  });

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {product ? 'Editar produto' : 'Novo produto'}
            </h2>
            <p className="text-sm text-slate-500">
              Cadastre insumos e produtos de limpeza com controle de estoque mínimo.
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
            <span className={labelCls}>Nome *</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Shampoo para estofados"
              className={inputCls}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Categoria</span>
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                list="product-categories"
                placeholder="Ex.: Insumos"
                className={inputCls}
              />
              <datalist id="product-categories">
                {categories.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className={labelCls}>Unidade</span>
              <input
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                list="product-units"
                placeholder="L, kg, un..."
                className={inputCls}
              />
              <datalist id="product-units">
                {UNITS.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className={labelCls}>Estoque mínimo</span>
              <input
                value={minStock}
                onChange={(event) => setMinStock(event.target.value)}
                inputMode="decimal"
                placeholder="0"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>
                {product ? 'Estoque atual' : 'Estoque inicial'}
              </span>
              <input
                value={stockQty}
                onChange={(event) => setStockQty(event.target.value)}
                inputMode="decimal"
                placeholder="0"
                disabled={!!product}
                className={cn(inputCls, product && 'bg-slate-50 text-slate-500')}
              />
              {product && (
                <span className="block text-[11px] text-slate-400 mt-1">
                  Use as movimentações para alterar o saldo.
                </span>
              )}
            </label>
            <label className="block">
              <span className={labelCls}>Custo unitário (R$)</span>
              <input
                value={cost}
                onChange={(event) => setCost(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                className={inputCls}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Fornecedor</span>
              <input
                value={supplier}
                onChange={(event) => setSupplier(event.target.value)}
                placeholder="Nome do fornecedor"
                className={inputCls}
              />
            </label>
            <label className="flex items-center gap-3 h-10 mt-5 px-3 rounded-lg border border-slate-200 bg-slate-50/60">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-blue"
              />
              <span className="text-sm text-slate-700">Produto ativo</span>
            </label>
          </div>

          <label className="block">
            <span className={labelCls}>Descrição</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Diluição, aplicação, observações..."
              className={`${inputCls} h-auto min-h-[76px] py-2`}
            />
          </label>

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
              {product ? 'Salvar alterações' : 'Cadastrar produto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
