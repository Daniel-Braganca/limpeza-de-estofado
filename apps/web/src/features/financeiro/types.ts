import type { PaymentMethod, WorkOrderStatus } from '../ordens-servico/types';

export type ReceivableStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELED';
export type ReceivableFilter = ReceivableStatus | 'OVERDUE' | 'ALL';

export type FinanceCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
};

export type FinanceWorkOrderRef = {
  id: string;
  number: number;
  status: WorkOrderStatus;
  total: string | number;
  paymentMethod?: PaymentMethod | null;
  scheduledAt?: string | null;
  executedAt?: string | null;
  createdAt: string;
};

export type ReceivablePayment = {
  id: string;
  receivableId: string;
  workOrderId: string;
  customerId: string;
  amount: string | number;
  method: PaymentMethod;
  paidAt: string;
  notes?: string | null;
  reference?: string | null;
  createdAt: string;
};

export type Receivable = {
  id: string;
  workOrderId: string;
  customerId: string;
  dueDate?: string | null;
  amountTotal: string | number;
  amountPaid: string | number;
  balance: string | number;
  status: ReceivableStatus;
  createdAt: string;
  updatedAt: string;
  customer: FinanceCustomer;
  workOrder: FinanceWorkOrderRef;
  payments: ReceivablePayment[];
};

export type ReceivablesResponse = {
  items: Receivable[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  counts: Record<'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELED' | 'OVERDUE', number>;
  totalOpen: number;
  totalOverdue: number;
};

export type FinanceSummary = {
  period: { from: string; to: string };
  openAmount: number;
  openCount: number;
  overdueAmount: number;
  overdueCount: number;
  received: number;
  receivedCount: number;
  expenses: number;
  expensesCount: number;
  net: number;
  byMethod: { method: PaymentMethod; total: number; count: number }[];
};

export type CashFlowDay = {
  date: string;
  received: number;
  expenses: number;
  balance: number;
};

export type CashFlowResponse = {
  period: { from: string; to: string };
  days: CashFlowDay[];
  totalReceived: number;
  totalExpenses: number;
  balance: number;
};
