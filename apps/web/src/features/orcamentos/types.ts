export type QuoteStatus =
  | 'DRAFT'
  | 'SENT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED';

export type PaymentMethod = 'PIX' | 'CASH' | 'CREDIT' | 'DEBIT' | 'TRANSFER';

export type QuoteCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  cpf?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
};

export type QuoteItem = {
  id: string;
  serviceId?: string | null;
  description: string;
  upholsteryType?: string | null;
  quantity: number;
  unitPrice: string | number;
  total: string | number;
};

export type Quote = {
  id: string;
  code: number;
  customerId: string;
  customer: QuoteCustomer;
  status: QuoteStatus;
  issuedAt: string;
  validUntil?: string | null;
  subtotal: string | number;
  discount: string | number;
  total: string | number;
  expectedPaymentMethod?: PaymentMethod | null;
  notes?: string | null;
  terms?: string | null;
  items: QuoteItem[];
};

export type QuotesResponse = {
  items: Quote[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  counts: Record<QuoteStatus, number>;
};

export type Service = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  basePrice: string | number;
};

export type CustomerSearchResponse = {
  items: QuoteCustomer[];
  total: number;
};
