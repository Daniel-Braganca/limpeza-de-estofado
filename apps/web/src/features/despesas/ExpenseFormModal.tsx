import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { moneyInput, parseMoney } from '../ordens-servico/money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from '../ordens-servico/status';
import type { PaymentMethod } from '../ordens-servico/types';
import { EXPENSE_CATEGORIES, type Expense } from './types';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const labelCls = 'block text-xs font-medium text-slate-600 mb-1';

function dateInput(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function ExpenseFormModal({
  open,
  onClose,
  expense,
}: {
  open: boolean;
  onClose: () => void;
  expense: Expense | null;
}) {
  const qc = useQueryClient();
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(dateInput());
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setDescription(expense?.description || '');
    setCategory(expense?.category || EXPENSE_CATEGORIES[0]);
    setAmount(expense ? moneyInput(expense.amount) : '');
    setPaidAt(dateInput(expense?.paidAt));
    setMethod(expense?.method ?? '');
    setNotes(expense?.notes || '');
  }, [open, expense]);

  const save = useMutation({
    mutationFn: async () => {
      const trimmed = description.trim();
      if (!trimmed) throw new Error('Informe a descrição da despesa.');
      if (!category.trim()) throw new Error('Informe a categoria da despesa.');
      const parsed = parseMoney(amount);
      if (parsed === undefined || Number.isNaN(parsed) || parsed <= 0) {
        throw new Error('Informe um valor de despesa válido.');
      }
      if (!paidAt) throw new Error('Informe a data da despesa.');

      const payload = {
        description: trimmed,
        category: category.trim(),
        amount: parsed,
        paidAt: new Date(`${paidAt}T12:00:00`).toISOString(),
        method: method || null,
        notes: notes.trim() || null,
      };
      if (expense) return api.patch<Expense>(`/expenses/${expense.id}`, payload);
      return api.post<Expense>('/expenses', payload);
    },
    onSuccess: () => {
      toast.success(expense ? 'Despesa atualizada.' : 'Despesa registrada.');
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['expenses-breakdown'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
      qc.invalidateQueries({ queryKey: ['finance-cash-flow'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar despesa.'),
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
              {expense ? 'Editar despesa' : 'Nova despesa'}
            </h2>
            <p className="text-sm text-slate-500">
              Registre custos para acompanhar o resultado do negócio.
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
            <span className={labelCls}>Descrição *</span>
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ex.: Compra de shampoo e impermeabilizante"
              className={inputCls}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Categoria *</span>
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                list="expense-categories"
                placeholder="Produtos e insumos"
                className={inputCls}
              />
              <datalist id="expense-categories">
                {EXPENSE_CATEGORIES.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className={labelCls}>Valor (R$) *</span>
              <input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                className={inputCls}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Data *</span>
              <input
                type="date"
                value={paidAt}
                onChange={(event) => setPaidAt(event.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={labelCls}>Forma de pagamento</span>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as PaymentMethod | '')}
                className={inputCls}
              >
                <option value="">Não informado</option>
                {PAYMENT_METHODS.map((value) => (
                  <option key={value} value={value}>
                    {PAYMENT_METHOD_LABEL[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className={labelCls}>Observação</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Detalhes, fornecedor, nota fiscal..."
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
              {expense ? 'Salvar alterações' : 'Registrar despesa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
