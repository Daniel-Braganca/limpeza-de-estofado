import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, Loader2, Scale, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { moneyInput, parseMoney } from '../ordens-servico/money';
import { WORK_ORDER_STATUS_META } from '../ordens-servico/status';
import type { WorkOrdersResponse } from '../ordens-servico/types';
import { parseQty, qtyInput } from './numbers';
import type { Product, ProductsResponse, StockMovementType } from './types';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const labelCls = 'block text-xs font-medium text-slate-600 mb-1';

const TYPE_OPTIONS: {
  value: StockMovementType;
  label: string;
  hint: string;
  icon: typeof ArrowDownToLine;
}[] = [
  { value: 'IN', label: 'Entrada', hint: 'Compra ou reposição', icon: ArrowDownToLine },
  { value: 'OUT', label: 'Saída', hint: 'Uso em OS ou perda', icon: ArrowUpFromLine },
  { value: 'ADJUST', label: 'Ajuste', hint: 'Correção de inventário', icon: Scale },
];

export function MovementModal({
  open,
  onClose,
  product,
  initialType = 'IN',
}: {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  initialType?: StockMovementType;
}) {
  const qc = useQueryClient();
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<StockMovementType>(initialType);
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [reason, setReason] = useState('');
  const [workOrderId, setWorkOrderId] = useState('');

  const productsQuery = useQuery({
    queryKey: ['stock-products-options'],
    queryFn: () => api.get<ProductsResponse>('/products?status=ACTIVE&pageSize=50'),
    enabled: open && !product,
  });

  const workOrdersQuery = useQuery({
    queryKey: ['stock-work-orders-options'],
    queryFn: () => api.get<WorkOrdersResponse>('/work-orders?pageSize=50'),
    enabled: open && type === 'OUT',
  });

  const products = productsQuery.data?.items ?? [];
  const selected = product ?? products.find((item) => item.id === productId) ?? null;
  const workOrders = (workOrdersQuery.data?.items ?? []).filter(
    (workOrder) => workOrder.status !== 'CANCELED',
  );

  useEffect(() => {
    if (!open) return;
    setProductId(product?.id ?? '');
    setType(initialType);
    setQuantity('');
    setUnitCost(product?.cost != null ? moneyInput(product.cost) : '');
    setReason('');
    setWorkOrderId('');
  }, [open, product, initialType]);

  useEffect(() => {
    if (type !== 'OUT') setWorkOrderId('');
  }, [type]);

  const parsedQuantity = parseQty(quantity);
  const preview = useMemo(() => {
    if (!selected || parsedQuantity === undefined) return null;
    const stock = Number(selected.stockQty);
    const delta =
      type === 'IN' ? parsedQuantity : type === 'OUT' ? -parsedQuantity : parsedQuantity;
    return Math.round((stock + delta + Number.EPSILON) * 100) / 100;
  }, [selected, parsedQuantity, type]);

  const save = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error('Selecione o produto.');
      const qty = parseQty(quantity);
      if (qty === undefined) throw new Error('Informe a quantidade.');
      if (type !== 'ADJUST' && qty <= 0) {
        throw new Error('A quantidade deve ser maior que zero.');
      }
      if (type === 'ADJUST' && qty === 0) {
        throw new Error('O ajuste deve ter uma quantidade diferente de zero.');
      }
      const stock = Number(selected.stockQty);
      if (type === 'OUT' && qty > stock) {
        throw new Error(
          `Estoque insuficiente. Disponível: ${qtyInput(stock)} ${selected.unit || 'un'}.`,
        );
      }
      if (type === 'ADJUST' && stock + qty < 0) {
        throw new Error('O ajuste deixaria o estoque negativo.');
      }

      const parsedCost = parseMoney(unitCost);
      if (parsedCost !== undefined && (Number.isNaN(parsedCost) || parsedCost < 0)) {
        throw new Error('Informe um custo unitário válido.');
      }
      if (type === 'ADJUST' && !reason.trim()) {
        throw new Error('Descreva o motivo do ajuste.');
      }

      return api.post<{ product: Product }>(`/products/${selected.id}/movements`, {
        type,
        quantity: qty,
        unitCost: type === 'IN' && parsedCost !== undefined ? parsedCost : null,
        reason: reason.trim() || null,
        workOrderId: type === 'OUT' && workOrderId ? workOrderId : null,
      });
    },
    onSuccess: (data) => {
      toast.success(
        `Movimentação registrada. Saldo: ${qtyInput(data.product.stockQty)} ${
          data.product.unit || 'un'
        }.`,
      );
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['stock-products-options'] });
      qc.invalidateQueries({ queryKey: ['stock-movements'] });
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao movimentar estoque.'),
  });

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  const unit = selected?.unit || 'un';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-ink">Movimentar estoque</h2>
            <p className="text-sm text-slate-500">
              Registre entradas, saídas e ajustes com histórico completo.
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
          {!product && (
            <label className="block">
              <span className={labelCls}>Produto *</span>
              <select
                value={productId}
                onChange={(event) => {
                  setProductId(event.target.value);
                  const found = products.find((item) => item.id === event.target.value);
                  setUnitCost(found?.cost != null ? moneyInput(found.cost) : '');
                }}
                className={inputCls}
              >
                <option value="">
                  {productsQuery.isLoading ? 'Carregando produtos...' : 'Selecione o produto'}
                </option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {selected && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">{selected.name}</p>
                <p className="text-xs text-slate-500">
                  {selected.category || 'Sem categoria'} • mínimo{' '}
                  {qtyInput(selected.minStock)} {unit}
                </p>
              </div>
              <div className="text-right whitespace-nowrap">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Saldo atual</p>
                <p className="text-lg font-semibold text-ink">
                  {qtyInput(selected.stockQty)} <span className="text-sm font-normal">{unit}</span>
                </p>
              </div>
            </div>
          )}

          <div>
            <span className={labelCls}>Tipo de movimentação *</span>
            <div className="grid grid-cols-3 gap-2">
              {TYPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = type === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setType(option.value)}
                    className={cn(
                      'rounded-lg border px-2 py-2.5 text-left transition-colors',
                      active
                        ? 'border-brand-blue bg-brand-blueLight text-brand-navy'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <Icon size={15} /> {option.label}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5 leading-tight">
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>
                Quantidade * {type === 'ADJUST' ? '(use negativo para reduzir)' : ''}
              </span>
              <input
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                inputMode="decimal"
                placeholder={type === 'ADJUST' ? 'Ex.: -1 ou 2' : '0'}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Custo unitário (R$)</span>
              <input
                value={unitCost}
                onChange={(event) => setUnitCost(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                disabled={type !== 'IN'}
                className={cn(inputCls, type !== 'IN' && 'bg-slate-50 text-slate-400')}
              />
            </label>
          </div>

          {preview !== null && (
            <p
              className={cn(
                'text-xs rounded-lg px-3 py-2',
                preview < 0
                  ? 'bg-red-50 text-red-700'
                  : 'bg-brand-blueLight/70 text-brand-navy',
              )}
            >
              Saldo após a movimentação:{' '}
              <strong>
                {qtyInput(preview)} {unit}
              </strong>
            </p>
          )}

          {type === 'OUT' && (
            <label className="block">
              <span className={labelCls}>Vincular à OS (consumo)</span>
              <select
                value={workOrderId}
                onChange={(event) => setWorkOrderId(event.target.value)}
                className={inputCls}
                disabled={workOrdersQuery.isLoading}
              >
                <option value="">
                  {workOrdersQuery.isLoading
                    ? 'Carregando ordens de serviço...'
                    : 'Não vincular'}
                </option>
                {workOrders.map((workOrder) => (
                  <option key={workOrder.id} value={workOrder.id}>
                    OS #{workOrder.number} • {workOrder.customer?.name} •{' '}
                    {WORK_ORDER_STATUS_META[workOrder.status].label}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-400 mt-1">
                O consumo ficará registrado no histórico da ordem de serviço.
              </span>
            </label>
          )}

          <label className="block">
            <span className={labelCls}>
              Motivo {type === 'ADJUST' ? '*' : ''}
            </span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={
                type === 'IN'
                  ? 'Compra de fornecedor, reposição...'
                  : type === 'OUT'
                    ? 'Uso na OS, perda, descarte...'
                    : 'Ajuste de inventário'
              }
              className={inputCls}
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
              Registrar movimentação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
