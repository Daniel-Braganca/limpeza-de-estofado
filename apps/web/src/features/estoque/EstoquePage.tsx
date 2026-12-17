import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn, formatBRL } from '@/lib/utils';
import { StatCard } from '@/components/ui/StatCard';
import { toNumber } from '../ordens-servico/money';
import { WORK_ORDER_STATUS_META } from '../ordens-servico/status';
import { MovementModal } from './MovementModal';
import { ProductFormModal } from './ProductFormModal';
import { qtyInput } from './numbers';
import {
  STOCK_MOVEMENT_META,
  stockState,
  type MovementsResponse,
  type Product,
  type ProductsResponse,
  type ProductStatusFilter,
  type ProductStockFilter,
  type StockMovementType,
} from './types';

const inputCls =
  'h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';

const TYPE_FILTERS: { value: StockMovementType | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'IN', label: 'Entradas' },
  { value: 'OUT', label: 'Saídas' },
  { value: 'ADJUST', label: 'Ajustes' },
];

function formatDateTime(value?: string | null) {  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function signedQty(type: StockMovementType, quantity: number) {
  const sign =
    type === 'IN' ? '+' : type === 'OUT' ? '-' : quantity > 0 ? '+' : quantity < 0 ? '-' : '';
  return `${sign}${qtyInput(Math.abs(quantity))}`;
}

function Pager({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100">
      <span className="text-xs text-slate-500">
        Página {page} de {pages}
      </span>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <ChevronLeft size={15} /> Anterior
        </button>
        <button
          onClick={() => onChange(Math.min(pages, page + 1))}
          disabled={page >= pages}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Próxima <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

function StockBadge({ product }: { product: Product }) {
  const state = stockState(product);
  return (
    <span
      className={cn(
        'inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap',
        state.badge,
      )}
    >
      {state.label}
    </span>
  );
}

export function EstoquePage() {
  const qc = useQueryClient();
  const [view, setView] = useState<'products' | 'movements'>('products');

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<ProductStatusFilter>('ACTIVE');
  const [stock, setStock] = useState<ProductStockFilter>('ALL');
  const [page, setPage] = useState(1);

  const [mSearch, setMSearch] = useState('');
  const [mDebounced, setMDebounced] = useState('');
  const [mType, setMType] = useState<StockMovementType | 'ALL'>('ALL');
  const [mPage, setMPage] = useState(1);

  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [movementOpen, setMovementOpen] = useState(false);
  const [movementProduct, setMovementProduct] = useState<Product | null>(null);
  const [movementType, setMovementType] = useState<StockMovementType>('IN');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMDebounced(mSearch.trim());
      setMPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [mSearch]);

  const productsQuery = useQuery({
    queryKey: ['products', debounced, category, status, stock, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '12',
        status,
        stock,
      });
      if (debounced) params.set('search', debounced);
      if (category) params.set('category', category);
      return api.get<ProductsResponse>(`/products?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const movementsQuery = useQuery({
    queryKey: ['stock-movements', mDebounced, mType, mPage],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(mPage),
        pageSize: '15',
      });
      if (mDebounced) params.set('search', mDebounced);
      if (mType !== 'ALL') params.set('type', mType);
      return api.get<MovementsResponse>(`/products/movements?${params.toString()}`);
    },
    enabled: view === 'movements',
    placeholderData: (previous) => previous,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/products/${id}`),
    onSuccess: () => {
      toast.success('Produto excluído.');
      setDeleteId(null);
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['stock-movements'] });
      qc.invalidateQueries({ queryKey: ['stock-products-options'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir produto.'),
  });

  const data = productsQuery.data;
  const items = data?.items ?? [];
  const stats = data?.stats;
  const movements = movementsQuery.data?.items ?? [];
  const movementSummary = movementsQuery.data?.summary;

  const openNew = () => {
    setEditing(null);
    setProductFormOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setProductFormOpen(true);
  };

  const openMovement = (product: Product | null, type: StockMovementType = 'IN') => {
    setMovementProduct(product);
    setMovementType(type);
    setMovementOpen(true);
  };

  const lowStockHint =
    stats && stats.lowStockCount > 0
      ? `${stats.lowStockCount} produto(s) para repor`
      : 'Nenhum alerta de reposição';

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Controle insumos e produtos de limpeza, acompanhe o estoque mínimo e registre o consumo
          por ordem de serviço.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <button
            onClick={() => openMovement(null)}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeftRight size={18} /> Movimentar estoque
          </button>
          <button
            onClick={openNew}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
          >
            <Plus size={18} /> Novo produto
          </button>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-card">
        <button
          onClick={() => setView('products')}
          className={cn(
            'inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-sm font-medium transition-colors',
            view === 'products'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:bg-slate-50',
          )}
        >
          <Package size={16} /> Produtos
        </button>
        <button
          onClick={() => setView('movements')}
          className={cn(
            'inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-sm font-medium transition-colors',
            view === 'movements'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:bg-slate-50',
          )}
        >
          <ArrowLeftRight size={16} /> Movimentações
        </button>
      </div>

      {view === 'products' && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard
              label="Produtos ativos"
              value={stats ? String(stats.activeProducts) : '—'}
              hint={stats ? `${stats.totalProducts} cadastrado(s)` : undefined}
            />
            <StatCard
              label="Estoque baixo"
              value={stats ? String(stats.lowStockCount) : '—'}
              hint={lowStockHint}
              tone={stats && stats.lowStockCount > 0 ? 'warn' : 'default'}
            />
            <StatCard
              label="Esgotados"
              value={stats ? String(stats.outOfStockCount) : '—'}
              hint={stats && stats.outOfStockCount > 0 ? 'Reposição necessária' : 'Todos disponíveis'}
              tone={stats && stats.outOfStockCount > 0 ? 'danger' : 'default'}
            />
            <StatCard
              label="Valor em estoque"
              value={stats ? formatBRL(stats.stockValue) : '—'}
              hint="Custo x saldo dos ativos"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
            <div className="p-4 border-b border-slate-100 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between">
                <div className="relative w-full lg:max-w-sm">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar por nome, categoria, fornecedor..."
                    className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setPage(1);
                    }}
                    className={inputCls}
                  >
                    <option value="">Todas as categorias</option>
                    {(data?.categories ?? []).map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                  <select
                    value={status}
                    onChange={(event) => {
                      setStatus(event.target.value as ProductStatusFilter);
                      setPage(1);
                    }}
                    className={inputCls}
                  >
                    <option value="ACTIVE">Ativos</option>
                    <option value="INACTIVE">Inativos</option>
                    <option value="ALL">Todos os status</option>
                  </select>
                  <select
                    value={stock}
                    onChange={(event) => {
                      setStock(event.target.value as ProductStockFilter);
                      setPage(1);
                    }}
                    className={inputCls}
                  >
                    <option value="ALL">Todo o estoque</option>
                    <option value="LOW">Estoque baixo</option>
                    <option value="OUT">Esgotados</option>
                  </select>
                  {productsQuery.isFetching && (
                    <Loader2 size={15} className="animate-spin text-slate-400" />
                  )}
                  {data ? (
                    <span className="text-sm text-slate-500 whitespace-nowrap">
                      {data.total} produto(s)
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {productsQuery.isLoading && (
              <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <Loader2 size={18} className="animate-spin" /> Carregando produtos...
              </div>
            )}

            {productsQuery.error && (
              <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
                {(productsQuery.error as Error).message || 'Erro ao carregar produtos.'}
              </div>
            )}

            {!productsQuery.isLoading && !productsQuery.error && items.length === 0 && (
              <div className="py-12 px-4 text-center">
                <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
                  <Package size={22} />
                </div>
                <p className="font-medium text-ink">Nenhum produto encontrado</p>
                <p className="text-sm text-slate-500 mt-1">
                  {debounced || category || status !== 'ACTIVE' || stock !== 'ALL'
                    ? 'Tente outra busca, categoria ou filtro de estoque.'
                    : 'Cadastre os insumos usados nos serviços para controlar o estoque.'}
                </p>
                <button
                  onClick={openNew}
                  className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
                >
                  <Plus size={18} /> Novo produto
                </button>
              </div>
            )}

            {!productsQuery.isLoading && items.length > 0 && (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                        <th className="px-4 py-2.5 font-medium">Produto</th>
                        <th className="px-4 py-2.5 font-medium">Categoria</th>
                        <th className="px-4 py-2.5 font-medium">Estoque</th>
                        <th className="px-4 py-2.5 font-medium">Mínimo</th>
                        <th className="px-4 py-2.5 font-medium text-right">Custo unit.</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((product) => (
                        <tr
                          key={product.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-ink truncate max-w-[240px]">
                                {product.name}
                              </p>
                              {!product.active && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-500">
                                  Inativo
                                </span>
                              )}
                            </div>
                            {product.supplier && (
                              <p className="text-xs text-slate-500 truncate max-w-[240px]">
                                {product.supplier}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {product.category || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-semibold text-ink">
                              {qtyInput(product.stockQty)}
                            </span>{' '}
                            <span className="text-xs text-slate-500">{product.unit || 'un'}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {qtyInput(product.minStock)} {product.unit || 'un'}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600 whitespace-nowrap">
                            {product.cost != null ? formatBRL(toNumber(product.cost)) : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <StockBadge product={product} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {deleteId === product.id ? (
                                <>
                                  <span className="text-xs text-red-700">Excluir?</span>
                                  <button
                                    onClick={() => remove.mutate(product.id)}
                                    disabled={remove.isPending}
                                    className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
                                  >
                                    {remove.isPending ? (
                                      <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                      'Sim'
                                    )}
                                  </button>
                                  <button
                                    onClick={() => setDeleteId(null)}
                                    className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    Não
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => openMovement(product, 'IN')}
                                    className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50"
                                    title="Registrar entrada"
                                    aria-label="Registrar entrada"
                                  >
                                    <ArrowDownToLine size={16} />
                                  </button>
                                  <button
                                    onClick={() => openMovement(product, 'OUT')}
                                    className="p-1.5 rounded-md text-red-500 hover:bg-red-50"
                                    title="Registrar saída"
                                    aria-label="Registrar saída"
                                  >
                                    <ArrowUpFromLine size={16} />
                                  </button>
                                  <button
                                    onClick={() => openEdit(product)}
                                    className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                                    title="Editar produto"
                                    aria-label="Editar produto"
                                  >
                                    <Pencil size={16} />
                                  </button>
                                  <button
                                    onClick={() => setDeleteId(product.id)}
                                    className="p-1.5 rounded-md text-red-500 hover:bg-red-50 hover:text-red-700"
                                    title="Excluir produto"
                                    aria-label="Excluir produto"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-slate-100">
                  {items.map((product) => (
                    <div key={product.id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-ink truncate">{product.name}</p>
                            {!product.active && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-500">
                                Inativo
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {product.category || 'Sem categoria'}
                            {product.supplier ? ` • ${product.supplier}` : ''}
                          </p>
                        </div>
                        <StockBadge product={product} />
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-slate-400">Saldo</p>
                          <p className="font-semibold text-ink">
                            {qtyInput(product.stockQty)} {product.unit || 'un'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">Mínimo</p>
                          <p className="text-slate-600">
                            {qtyInput(product.minStock)} {product.unit || 'un'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">Custo</p>
                          <p className="text-slate-600">
                            {product.cost != null ? formatBRL(toNumber(product.cost)) : '—'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 mt-3">
                        {deleteId === product.id ? (
                          <>
                            <span className="text-xs text-red-700">Excluir produto?</span>
                            <button
                              onClick={() => remove.mutate(product.id)}
                              disabled={remove.isPending}
                              className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60"
                            >
                              {remove.isPending ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                'Sim'
                              )}
                            </button>
                            <button
                              onClick={() => setDeleteId(null)}
                              className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Não
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => openMovement(product, 'IN')}
                              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-emerald-200 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                            >
                              <ArrowDownToLine size={14} /> Entrada
                            </button>
                            <button
                              onClick={() => openMovement(product, 'OUT')}
                              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              <ArrowUpFromLine size={14} /> Saída
                            </button>
                            <button
                              onClick={() => openEdit(product)}
                              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil size={14} /> Editar
                            </button>
                            <button
                              onClick={() => setDeleteId(product.id)}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label="Excluir produto"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {data && (
              <Pager
                page={data.page}
                pages={data.pages}
                onChange={(next) => {
                  setPage(next);
                  setDeleteId(null);
                }}
              />
            )}
          </div>
        </>
      )}

      {view === 'movements' && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard
              label="Entradas"
              value={movementSummary ? String(movementSummary.inCount) : '—'}
              hint={
                movementSummary
                  ? `${qtyInput(movementSummary.totalIn)} unidade(s) recebida(s)`
                  : undefined
              }
              tone="success"
            />
            <StatCard
              label="Saídas"
              value={movementSummary ? String(movementSummary.outCount) : '—'}
              hint={
                movementSummary
                  ? `${qtyInput(movementSummary.totalOut)} unidade(s) consumida(s)`
                  : undefined
              }
              tone="danger"
            />
            <StatCard
              label="Ajustes"
              value={movementSummary ? String(movementSummary.adjustCount) : '—'}
              hint="Correções de inventário"
              tone="warn"
            />
            <StatCard
              label="Movimentações"
              value={movementsQuery.data ? String(movementsQuery.data.total) : '—'}
              hint="No filtro atual"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-card">
            <div className="p-4 border-b border-slate-100">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between">
                <div className="relative w-full lg:max-w-sm">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={mSearch}
                    onChange={(event) => setMSearch(event.target.value)}
                    placeholder="Buscar por produto, categoria ou motivo..."
                    className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    {TYPE_FILTERS.map((filter) => (
                      <button
                        key={filter.value}
                        onClick={() => {
                          setMType(filter.value);
                          setMPage(1);
                        }}
                        className={cn(
                          'h-8 px-3 rounded-md text-xs font-medium transition-colors',
                          mType === filter.value
                            ? 'bg-white text-ink shadow-sm'
                            : 'text-slate-500 hover:text-slate-700',
                        )}
                      >
                        {filter.label}
                      </button>
                    ))}
                  </div>
                  {movementsQuery.isFetching && (
                    <Loader2 size={15} className="animate-spin text-slate-400" />
                  )}
                  {movementsQuery.data ? (
                    <span className="text-sm text-slate-500 whitespace-nowrap">
                      {movementsQuery.data.total} registro(s)
                    </span>
                  ) : null}
                  <button
                    onClick={() => openMovement(null)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-brand-navy text-white text-xs font-medium hover:bg-brand-navyLight"
                  >
                    <Plus size={15} /> Nova movimentação
                  </button>
                </div>
              </div>
            </div>

            {movementsQuery.isLoading && (
              <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <Loader2 size={18} className="animate-spin" /> Carregando movimentações...
              </div>
            )}

            {movementsQuery.error && (
              <div className="m-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
                {(movementsQuery.error as Error).message || 'Erro ao carregar movimentações.'}
              </div>
            )}

            {!movementsQuery.isLoading &&
              !movementsQuery.error &&
              movements.length === 0 && (
                <div className="py-12 px-4 text-center">
                  <div className="mx-auto h-12 w-12 rounded-full bg-brand-blueLight text-brand-blue flex items-center justify-center mb-3">
                    <ArrowLeftRight size={22} />
                  </div>
                  <p className="font-medium text-ink">Nenhuma movimentação encontrada</p>
                  <p className="text-sm text-slate-500 mt-1">
                    {mDebounced || mType !== 'ALL'
                      ? 'Tente outra busca ou tipo de movimentação.'
                      : 'Registre entradas e saídas para acompanhar o histórico do estoque.'}
                  </p>
                  <button
                    onClick={() => openMovement(null)}
                    className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight"
                  >
                    <Plus size={18} /> Nova movimentação
                  </button>
                </div>
              )}

            {!movementsQuery.isLoading && movements.length > 0 && (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                        <th className="px-4 py-2.5 font-medium">Data</th>
                        <th className="px-4 py-2.5 font-medium">Produto</th>
                        <th className="px-4 py-2.5 font-medium">Tipo</th>
                        <th className="px-4 py-2.5 font-medium text-right">Qtd.</th>
                        <th className="px-4 py-2.5 font-medium text-right">Custo unit.</th>
                        <th className="px-4 py-2.5 font-medium">Motivo</th>
                        <th className="px-4 py-2.5 font-medium">OS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movements.map((movement) => {
                        const meta = STOCK_MOVEMENT_META[movement.type];
                        const qty = toNumber(movement.quantity);
                        return (
                          <tr
                            key={movement.id}
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                          >
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {formatDateTime(movement.createdAt)}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-ink truncate max-w-[220px]">
                                {movement.product.name}
                              </p>
                              {movement.product.category && (
                                <p className="text-xs text-slate-500">
                                  {movement.product.category}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap',
                                  meta.badge,
                                )}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td
                              className={cn(
                                'px-4 py-3 text-right font-semibold whitespace-nowrap',
                                movement.type === 'IN'
                                  ? 'text-emerald-600'
                                  : movement.type === 'OUT'
                                    ? 'text-red-600'
                                    : 'text-amber-600',
                              )}
                            >
                              {signedQty(movement.type, qty)}{' '}
                              <span className="text-xs font-normal text-slate-500">
                                {movement.product.unit || 'un'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right text-slate-600 whitespace-nowrap">
                              {movement.unitCost != null
                                ? formatBRL(toNumber(movement.unitCost))
                                : '—'}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              <p className="truncate max-w-[220px]">{movement.reason || '—'}</p>
                            </td>
                            <td className="px-4 py-3">
                              {movement.workOrder ? (
                                <div className="whitespace-nowrap">
                                  <p className="font-medium text-ink">
                                    OS #{movement.workOrder.number}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {movement.workOrder.customer?.name || '—'} •{' '}
                                    {WORK_ORDER_STATUS_META[movement.workOrder.status].label}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-slate-100">
                  {movements.map((movement) => {
                    const meta = STOCK_MOVEMENT_META[movement.type];
                    const qty = toNumber(movement.quantity);
                    return (
                      <div key={movement.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-ink truncate">
                              {movement.product.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatDateTime(movement.createdAt)}
                              {movement.reason ? ` • ${movement.reason}` : ''}
                            </p>
                          </div>
                          <div className="text-right whitespace-nowrap">
                            <p
                              className={cn(
                                'font-semibold',
                                movement.type === 'IN'
                                  ? 'text-emerald-600'
                                  : movement.type === 'OUT'
                                    ? 'text-red-600'
                                    : 'text-amber-600',
                              )}
                            >
                              {signedQty(movement.type, qty)} {movement.product.unit || 'un'}
                            </p>
                            <span
                              className={cn(
                                'inline-flex items-center text-[10px] font-medium px-1.5 py-0.5 rounded-full border',
                                meta.badge,
                              )}
                            >
                              {meta.label}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                          <span>
                            {movement.unitCost != null
                              ? `Custo ${formatBRL(toNumber(movement.unitCost))}`
                              : 'Custo não informado'}
                          </span>
                          <span>
                            {movement.workOrder
                              ? `OS #${movement.workOrder.number} • ${movement.workOrder.customer?.name || ''}`
                              : 'Sem OS vinculada'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {movementsQuery.data && (
              <Pager
                page={movementsQuery.data.page}
                pages={movementsQuery.data.pages}
                onChange={setMPage}
              />
            )}
          </div>

          {stats && stats.lowStockCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3">
              <AlertTriangle size={18} className="text-amber-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-800">
                  {stats.lowStockCount} produto(s) no estoque mínimo
                </p>
                <button
                  onClick={() => {
                    setView('products');
                    setStock('LOW');
                    setStatus('ACTIVE');
                    setPage(1);
                  }}
                  className="text-xs font-medium text-amber-700 underline underline-offset-2 mt-1"
                >
                  Ver produtos que precisam de reposição
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ProductFormModal
        open={productFormOpen}
        onClose={() => setProductFormOpen(false)}
        product={editing}
        categories={data?.categories ?? []}
      />

      <MovementModal
        open={movementOpen}
        onClose={() => setMovementOpen(false)}
        product={movementProduct}
        initialType={movementType}
      />
    </div>
  );
}
