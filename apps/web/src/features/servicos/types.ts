export type ServiceItem = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  basePrice: string | number;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};
