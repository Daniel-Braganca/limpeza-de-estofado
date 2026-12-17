import { useQuery } from '@tanstack/react-query';
import { StatCard } from '@/components/ui/StatCard';
import { formatBRL } from '@/lib/utils';
import { api } from '@/lib/api';
import { CalendarClock, MapPin, Phone, Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

type Summary = {
  cards: {
    billedMonth: number; totalReceived: number; pendingAmount: number; expensesMonth: number;
    estimatedProfit: number; appointmentsMonth: number; pendingQuotes: number; upcomingCount: number;
  };
  revenueByMonth: { mes: string; valor: number }[];
  upcoming: { id: string; customerName: string; time: string; serviceType: string; address: string; whatsapp: string | null; status: string }[];
};

function fmtTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['dashboard-summary'], queryFn: () => api.get<Summary>('/dashboard/summary') });

  if (isLoading) return <div className="py-16 text-center text-slate-500 flex items-center justify-center gap-2"><Loader2 className="animate-spin" size={18} /> Carregando indicadores...</div>;
  if (error || !data) return <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 p-4 text-sm">Não foi possível carregar o dashboard. {(error as any)?.message || ''}</div>;

  const c = data.cards;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Faturamento do mês" value={formatBRL(c.billedMonth)} hint="Ordens de serviço do mês" />
        <StatCard label="Total recebido" value={formatBRL(c.totalReceived)} hint="Pagamentos recebidos no mês" tone="success" />
        <StatCard label="Valores pendentes" value={formatBRL(c.pendingAmount)} hint="Saldo a receber" tone="warn" />
        <StatCard label="Despesas do mês" value={formatBRL(c.expensesMonth)} hint="Despesas registradas no mês" tone="danger" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Lucro estimado" value={formatBRL(c.estimatedProfit)} hint="Recebido - despesas do mês" tone={c.estimatedProfit >= 0 ? 'success' : 'danger'} />
        <StatCard label="Atendimentos no mês" value={String(c.appointmentsMonth)} hint="Agendamentos no mês" />
        <StatCard label="Orçamentos aguardando" value={String(c.pendingQuotes)} hint="Aguardando aprovação/envio" tone="warn" />
        <StatCard label="Próximos agendamentos" value={String(c.upcomingCount)} hint="A partir de agora" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-ink">Recebimentos por mês</h2>
            <p className="text-sm text-slate-500">Últimos 6 meses (valores recebidos)</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueByMonth} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `R$${v}`} />
                <Tooltip formatter={(value: number) => formatBRL(value)} cursor={{ fill: '#F8FAFC' }} />
                <Bar dataKey="valor" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">Próximos atendimentos</h2>
              <p className="text-sm text-slate-500">Agendamentos futuros</p>
            </div>
            <CalendarClock size={18} className="text-brand-blue" />
          </div>
          <div className="space-y-3">
            {data.upcoming.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Nenhum atendimento agendado.</p>}
            {data.upcoming.map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm text-ink">{a.customerName}</p>
                  <span className="text-xs font-semibold text-brand-blue bg-brand-blueLight px-2 py-1 rounded-md">{fmtTime(a.time)}</span>
                </div>
                <p className="text-sm text-slate-600 mt-1">{a.serviceType}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <MapPin size={14} /> <span className="truncate">{a.address}</span>
                </div>
                {a.whatsapp && (
                  <a href={`https://wa.me/${a.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-green-700 hover:underline">
                    <Phone size={13} /> WhatsApp
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}