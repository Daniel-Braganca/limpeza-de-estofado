import type { WorkOrderStatus } from '../ordens-servico/types';

export type StockMovementType = 'IN' | 'OUT' | 'ADJUST';

export type Product = {
  id: string;
  name: string;
  category?: string | null;
  description?: string | null;
  unit?: string | null;
  stockQty: string | number;
  minStock: string | number;
  cost?: string | number | null;
  supplier?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductMovement = {
  id: string;
  productId: string;
  type: StockMovementType;
  quantity: string | number;
  unitCost?: string | number | null;
  reason?: string | null;
  workOrderId?: string | null;
  createdAt: string;
  product: {
    id: string;
    name: string;
    unit?: string | null;
    category?: string | null;
  };
  workOrder?: {
    id: string;
    number: number;
    status: WorkOrderStatus;
    customer?: { id: string; name: string } | null;
  } | null;
};

export type ProductStats = {
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockValue: number;
};

export type ProductsResponse = {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  stats: ProductStats;
  categories: string[];
};

export type MovementsResponse = {
  items: ProductMovement[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  summary: {
    inCount: number;
    outCount: number;
    adjustCount: number;
    totalIn: number;
    totalOut: number;
  };
};

export type ProductStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';
export type ProductStockFilter = 'ALL' | 'LOW' | 'OUT';

export const STOCK_MOVEMENT_META: Record<
  StockMovementType,
  { label: string; short: string; badge: string }
> = {
  IN: {
    label: 'Entrada',
    short: 'Entrada',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  OUT: {
    label: 'Saída',
    short: 'Saída',
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
  ADJUST: {
    label: 'Ajuste',
    short: 'Ajuste',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
};

export function stockState(product: Product) {
  const stock = Number(product.stockQty);
  const min = Number(product.minStock);
  if (stock <= 0) {
    return {
      key: 'OUT' as const,
      label: 'Esgotado',
      badge: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (stock <= min) {
    return {
      key: 'LOW' as const,
      label: 'Estoque baixo',
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    key: 'OK' as const,
    label: 'Em estoque',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
}
