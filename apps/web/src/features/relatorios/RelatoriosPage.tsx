import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Download,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { StatCard } from '@/components/ui/StatCard';
import { api, apiBlob, saveBlob } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';

type ReportData = {
  range: { from: string; to: string; monthly: boolean; days: number };
  cards: {
    received: number;
    expenses: number;
    profit: number;
    billed: number;
    doneTotal: number;
    doneOrders: number;
    workOrders: number;
    canceledOrders: number;
    ticketAverage: number;
    appointments: number;
    quotesCreated: number;
    quotesApproved: number;
    conversionRate: number;
    stockCost: number;
    outstanding: number;
    outstandingCount: number;
    paymentsCount: number;
    expensesCount: number;
  };
  paymentByMethod: { method: string; label: string; count: number; total: number }[];
  expensesByCategory: { category: string; count: number; total: number }[];
  topServices: { description: string; quantity: number; count: number; total: number }[];
  topCustomers: { customerId: string; name: string; count: number; total: number }[];
  quoteStatuses: { status: string; label: string; count: number; total: number }[];
  workOrderStatuses: { status: string; label: string; count: number }[];
  series: { key: string; label: string; recebido: number; despesas: number; saldo: number }[];
};

const PALETTE = ['#2563EB', '#16A34A', '#F59E0B', '#DC2626', '#7C3AED', '#0891B2', '#64748B', '#DB2777'];

function dateInput(date: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

const PRESETS = [
  {
    key: 'current-month',
    label: 'Este mês',
    range: () => {
      const now = new Date();
      return { from: dateInput(startOfMonth(now)), to: dateInput(now) };
    },
  },
  {
    key: 'last-month',
    label: 'Mês passado',
    range: () => {
      const now = new Date();
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: dateInput(first), to: dateInput(last) };
    },
  },
  {
    key: 'last-30',
    label: 'Últimos 30 dias',
    range: () => {
      const now = new Date();
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      return { from: dateInput(start), to: dateInput(now) };
    },
  },
  {
    key: 'last-90',
    label: 'Últimos 90 dias',
    range: () => {
      const now = new Date();
      const start = new Date(now);
      start.setDate(start.getDate() - 89);
      return { from: dateInput(start), to: dateInput(now) };
    },
  },
  {
    key: 'current-year',
    label: 'Este ano',
    range: () => {
      const now = new Date();
      return { from: dateInput(new Date(now.getFullYear(), 0, 1)), to: dateInput(now) };
    },
  },
];

function fmtDate(value: string) {
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function pct(value: number, total: number) {
  if (!total) return '0%';
  return `${Math.round((value / total) * 100)}%`;
}

const cardCls = 'bg-white rounded-xl border border-slate-200/80 shadow-card p-5';

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
    </div>
  );
}

export function RelatoriosPage() {
  const [preset, setPreset] = useState('current-month');
  const initial = useMemo(() => PRESETS[0].range(), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const query = `from=${from}&to=${to}`;

  const reportQuery = useQuery({
    queryKey: ['reports', from, to],
    queryFn: () => api.get<ReportData>(`/reports/overview?${query}`),
  });

  const applyPreset = (key: string) => {
    const found = PRESETS.find((item) => item.key === key);
    if (!found) return;
    const range = found.range();
    setPreset(key);
    setFrom(range.from);
    setTo(range.to);
  };

  const exportPdf = async () => {
    try {
      const blob = await apiBlob(`/reports/export?${query}`);
      saveBlob(blob, `relatorio-${from}-a-${to}.pdf`);
      toast.success('Relatório exportado em PDF.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao exportar relatório.');
    }
  };

  const data = reportQuery.data;
  const cards = data?.cards;
  const totalPayments = data?.paymentByMethod.reduce((sum, row) => sum + row.total, 0) ?? 0;
  const totalExpenses = data?.expensesByCategory.reduce((sum, row) => sum + row.total, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink flex items-center gap-2">
              <BarChart3 size={18} className="text-brand-blue" /> Relatórios gerenciais
            </h2>
            <p className="text-sm text-slate-500">
              Analise faturamento, despesas, serviços e clientes por período.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => reportQuery.refetch()}
              disabled={reportQuery.isFetching}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={15} className={cn(reportQuery.isFetching && 'animate-spin')} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={exportPdf}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
            >
              <Download size={15} /> Exportar PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => applyPreset(item.key)}
              className={cn(
                'h-8 px-3 rounded-lg text-xs font-medium border transition-colors',
                preset === item.key
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Data inicial</span>
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setPreset('custom');
                setFrom(event.target.value);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Data final</span>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setPreset('custom');
                setTo(event.target.value);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
          </label>
          {data && (
            <p className="text-xs text-slate-500 pb-2">
              {fmtDate(data.range.from)} a {fmtDate(data.range.to)} ·{' '}
              {data.range.monthly ? 'agrupado por mês' : 'agrupado por dia'}
            </p>
          )}
        </div>
      </div>

      {reportQuery.isLoading && (
        <div className="py-16 text-center text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="animate-spin" size={18} /> Carregando relatório...
        </div>
      )}

      {reportQuery.error && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 p-4 text-sm">
          Não foi possível carregar o relatório. {(reportQuery.error as Error).message}
        </div>
      )}

      {cards && data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Total recebido"
              value={formatBRL(cards.received)}
              hint={`${cards.paymentsCount} pagamento(s) no período`}
              tone="success"
            />
            <StatCard
              label="Despesas pagas"
              value={formatBRL(cards.expenses)}
              hint={`${cards.expensesCount} despesa(s) no período`}
              tone="danger"
            />
            <StatCard
              label="Lucro do período"
              value={formatBRL(cards.profit)}
              hint="Recebido − despesas pagas"
              tone={cards.profit >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              label="A receber (carteira)"
              value={formatBRL(cards.outstanding)}
              hint={`${cards.outstandingCount} cobrança(s) em aberto`}
              tone="warn"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard label="Faturamento emitido" value={formatBRL(cards.billed)} hint="Ordens de serviço do período" />
            <StatCard
              label="Ticket médio"
              value={formatBRL(cards.ticketAverage)}
              hint={`${cards.doneOrders} OS concluída(s)`}
            />
            <StatCard
              label="Conversão de orçamentos"
              value={`${cards.conversionRate}%`}
              hint={`${cards.quotesApproved} de ${cards.quotesCreated} aprovados`}
              tone={cards.conversionRate >= 50 ? 'success' : 'warn'}
            />
            <StatCard
              label="Custo de produtos"
              value={formatBRL(cards.stockCost)}
              hint="Consumo em ordens de serviço"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className={cn(cardCls, 'xl:col-span-2')}>
              <SectionTitle title="Recebimentos x despesas" sub="Evolução do fluxo de caixa no período" />
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.series} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="recebidoGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#16A34A" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="despesasGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#DC2626" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" minTickGap={18} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={(v) => `R$${v}`} />
                    <Tooltip
                      formatter={(value: number, name) => [formatBRL(value), name === 'recebido' ? 'Recebido' : 'Despesas']}
                      cursor={{ stroke: '#CBD5E1' }}
                    />
                    <Legend
                      formatter={(value) => (value === 'recebido' ? 'Recebido' : 'Despesas')}
                      iconType="circle"
                      wrapperStyle={{ fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="recebido"
                      stroke="#16A34A"
                      strokeWidth={2}
                      fill="url(#recebidoGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="despesas"
                      stroke="#DC2626"
                      strokeWidth={2}
                      fill="url(#despesasGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={cardCls}>
              <SectionTitle title="Recebimentos por forma" sub="Participação no total recebido" />
              {data.paymentByMethod.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">Nenhum recebimento no período.</p>
              ) : (
                <>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.paymentByMethod}
                          dataKey="total"
                          nameKey="label"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                        >
                          {data.paymentByMethod.map((row, index) => (
                            <Cell key={row.method} fill={PALETTE[index % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => formatBRL(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {data.paymentByMethod.map((row, index) => (
                      <li key={row.method} className="flex items-center gap-2 text-xs">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ background: PALETTE[index % PALETTE.length] }}
                        />
                        <span className="text-slate-600 flex-1 truncate">{row.label}</span>
                        <span className="text-slate-500">{pct(row.total, totalPayments)}</span>
                        <span className="font-medium text-ink tabular-nums">{formatBRL(row.total)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className={cardCls}>
              <SectionTitle title="Despesas por categoria" sub="Onde o dinheiro foi gasto" />
              {data.expensesByCategory.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">Nenhuma despesa no período.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.expensesByCategory.slice(0, 8)}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                      <XAxis type="number" tickLine={false} axisLine={false} fontSize={11} tickFormatter={(v) => `R$${v}`} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        width={100}
                      />
                      <Tooltip formatter={(value: number) => formatBRL(value)} cursor={{ fill: '#F8FAFC' }} />
                      <Bar dataKey="total" fill="#DC2626" radius={[0, 6, 6, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className={cardCls}>
              <SectionTitle title="Serviços mais vendidos" sub="Por valor total no período" />
              {data.topServices.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">Nenhum serviço no período.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                        <th className="py-2 pr-2 font-medium">Serviço</th>
                        <th className="py-2 px-2 font-medium text-center">Qtd</th>
                        <th className="py-2 pl-2 font-medium text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topServices.map((row) => (
                        <tr key={row.description} className="border-b border-slate-50 last:border-0">
                          <td className="py-2 pr-2 text-ink">
                            <span className="block truncate max-w-[220px]" title={row.description}>
                              {row.description}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center text-slate-600 tabular-nums">{row.quantity}</td>
                          <td className="py-2 pl-2 text-right font-medium text-ink tabular-nums">
                            {formatBRL(row.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className={cardCls}>
              <SectionTitle title="Principais clientes" sub="Por faturamento no período" />
              {data.topCustomers.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">Nenhum cliente no período.</p>
              ) : (
                <ol className="space-y-2">
                  {data.topCustomers.map((row, index) => (
                    <li key={row.customerId} className="flex items-center gap-2 text-sm">
                      <span className="h-6 w-6 shrink-0 rounded-md bg-brand-blueLight text-brand-navy text-xs font-semibold flex items-center justify-center">
                        {index + 1}
                      </span>
                      <span className="flex-1 truncate text-ink" title={row.name}>
                        {row.name}
                      </span>
                      <span className="text-xs text-slate-500">{row.count} OS</span>
                      <span className="font-medium text-ink tabular-nums">{formatBRL(row.total)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className={cardCls}>
              <SectionTitle title="Orçamentos por status" sub="Criados no período" />
              {data.quoteStatuses.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">Nenhum orçamento no período.</p>
              ) : (
                <ul className="space-y-2">
                  {data.quoteStatuses.map((row) => (
                    <li key={row.status} className="flex items-center gap-2 text-sm">
                      <span className="flex-1 text-slate-600">{row.label}</span>
                      <span className="text-xs text-slate-500">{row.count}x</span>
                      <span className="font-medium text-ink tabular-nums">{formatBRL(row.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={cardCls}>
              <SectionTitle title="Ordens de serviço" sub="Status no período" />
              {data.workOrderStatuses.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">Nenhuma OS no período.</p>
              ) : (
                <>
                  <ul className="space-y-2">
                    {data.workOrderStatuses.map((row) => (
                      <li key={row.status} className="flex items-center gap-2 text-sm">
                        <span className="flex-1 text-slate-600">{row.label}</span>
                        <span className="font-medium text-ink tabular-nums">{row.count}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp size={13} className="text-success" /> {cards.workOrders} ativa(s)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <TrendingDown size={13} className="text-danger" /> {cards.canceledOrders} cancelada(s)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wallet size={13} /> {cards.appointments} agendamento(s)
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
