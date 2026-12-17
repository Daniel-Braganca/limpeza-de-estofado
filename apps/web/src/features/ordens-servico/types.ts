export type WorkOrderStatus = 'OPEN' | 'SCHEDULED' | 'IN_PROGRESS' | 'DONE' | 'CANCELED';

export type PaymentMethod = 'PIX' | 'CASH' | 'CREDIT' | 'DEBIT' | 'TRANSFER';

export type WorkOrderCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  cpf?: string | null;
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
};

export type WorkOrderItem = {
  id?: string;
  serviceId?: string | null;
  description: string;
  upholsteryType?: string | null;
  quantity: number;
  unitPrice: string | number;
  total?: string | number;
};

export type WorkOrderDetails = {
  id?: string;
  upholsteryType?: string | null;
  seatsQty?: number | null;
  condition?: string | null;
  stains?: string | null;
  fabricNotes?: string | null;
  productsUsed?: string | null;
  procedures?: string | null;
};

export type WorkOrderPayment = {
  id: string;
  amount: string | number;
  method?: PaymentMethod | null;
  paidAt: string;
};

export type WorkOrderReceivable = {
  id: string;
  amountTotal: string | number;
  balance: string | number;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELED';
  payments: WorkOrderPayment[];
};

export type WorkOrderQuote = {
  id: string;
  code: number;
  status: string;
  total?: string | number;
};

export type WorkOrderAppointment = {
  id: string;
  startAt: string;
  status: string;
  serviceType?: string | null;
};

export type WorkOrderStockMovement = {
  id: string;
  type: 'IN' | 'OUT' | 'ADJUST';
  quantity: string | number;
  unitCost?: string | number | null;
  reason?: string | null;
  createdAt: string;
  product: {
    id: string;
    name: string;
    unit?: string | null;
    category?: string | null;
    cost?: string | number | null;
  };
};

export type WorkOrderPhoto = {
  id: string;
  workOrderId?: string;
  kind: 'BEFORE' | 'AFTER';
  url: string;
  thumbnailUrl?: string | null;
  note?: string | null;
  takenAt?: string | null;
  createdAt: string;
};

export type WorkOrder = {
  id: string;
  number: number;
  customerId: string;
  customer: WorkOrderCustomer;
  quoteId?: string | null;
  quote?: WorkOrderQuote | null;
  appointmentId?: string | null;
  appointment?: WorkOrderAppointment | null;
  addressSnapshot?: Record<string, unknown> | null;
  scheduledAt?: string | null;
  executedAt?: string | null;
  status: WorkOrderStatus;
  subtotal: string | number;
  discount: string | number;
  total: string | number;
  paymentMethod?: PaymentMethod | null;
  technicalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  items: WorkOrderItem[];
  details: WorkOrderDetails[];
  photos: WorkOrderPhoto[];
  stockMovements: WorkOrderStockMovement[];
  receivable?: WorkOrderReceivable | null;
};

export type WorkOrdersResponse = {
  items: WorkOrder[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  counts: Record<WorkOrderStatus, number>;
  totalValue: number;
};

export type Service = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  basePrice: string | number;
};

export type CustomerSearchResponse = {
  items: WorkOrderCustomer[];
  total: number;
};

export type QuoteOption = {
  id: string;
  code: number;
  status: string;
  total: string | number;
  customerId: string;
  discount?: string | number;
  notes?: string | null;
  expectedPaymentMethod?: PaymentMethod | null;
  customer: WorkOrderCustomer;
  items: WorkOrderItem[];
  workOrder?: { id: string; number?: number } | null;
};

export type AppointmentOption = {
  id: string;
  startAt: string;
  serviceType?: string | null;
  expectedValue?: string | number | null;
  customerId: string;
  customer: WorkOrderCustomer;
  workOrderId?: string | null;
  status: string;
};
