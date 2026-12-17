export type AppointmentStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'EN_ROUTE'
  | 'IN_PROGRESS'
  | 'DONE'
  | 'CANCELED';

export type AppointmentCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
};

export type Appointment = {
  id: string;
  customerId: string;
  startAt: string;
  endAt?: string | null;
  serviceType?: string | null;
  expectedValue?: string | number | null;
  status: AppointmentStatus;
  notes?: string | null;
  customer: AppointmentCustomer;
};

export type AgendaResponse = {
  items: Appointment[];
  total: number;
  counts: Record<AppointmentStatus, number>;
  expectedValue: number;
};

export type CustomerSearchResponse = {
  items: AppointmentCustomer[];
  total: number;
};
