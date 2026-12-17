export type Customer = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  cpf?: string | null;
  email?: string | null;
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  notes?: string | null;
  createdAt: string;
};

export type CustomerListResponse = {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};