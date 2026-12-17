import type { PaymentMethod } from '../ordens-servico/types';

export type Expense = {
  id: string;
  description: string;
  category: string;
  amount: string | number;
  paidAt: string;
  method?: PaymentMethod | null;
  notes?: string | null;
  createdById?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ExpensesResponse = {
  items: Expense[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  totalAmount: number;
  byCategory: { category: string; total: number; count: number }[];
};

export const EXPENSE_CATEGORIES = [
  'Produtos e insumos',
  'Combustível',
  'Equipamentos',
  'Manutenção',
  'Transporte',
  'Marketing',
  'Impostos',
  'Salários',
  'Aluguel',
  'Outros',
];
