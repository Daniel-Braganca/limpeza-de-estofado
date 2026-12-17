import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  Camera,
  Check,
  Download,
  ImagePlus,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, apiBlob, apiUpload, assetUrl, saveBlob } from '@/lib/api';
import { compressImage } from '@/lib/images';
import { openWhatsApp } from '@/lib/whatsapp';
import { cn, formatBRL } from '@/lib/utils';
import { toNumber } from './money';
import {
  PAYMENT_METHOD_LABEL,
  RECEIVABLE_STATUS_LABEL,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TRANSITIONS,
} from './status';
import type { WorkOrder, WorkOrderPhoto, WorkOrderStatus } from './types';

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatDateTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function addressOf(workOrder: WorkOrder) {
  const snapshot = workOrder.addressSnapshot;
  if (snapshot && typeof snapshot === 'object' && typeof snapshot.full === 'string') {
    return snapshot.full;
  }
  return [
    [workOrder.customer.street, workOrder.customer.number].filter(Boolean).join(', '),
    workOrder.customer.complement,
    workOrder.customer.neighborhood,
    [workOrder.customer.city, workOrder.customer.state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' • ');
}

const transitionLabel: Record<WorkOrderStatus, string> = {
  OPEN: 'Reabrir',
  SCHEDULED: 'Agendar',
  IN_PROGRESS: 'Iniciar execução',
  DONE: 'Concluir',
  CANCELED: 'Cancelar OS',
};

function transitionIcon(status: WorkOrderStatus) {
  if (status === 'DONE') return <Check size={16} />;
  if (status === 'IN_PROGRESS') return <Play size={16} />;
  if (status === 'CANCELED') return <XCircle size={16} />;
  if (status === 'OPEN') return <RotateCcw size={16} />;
  return <CalendarClock size={16} />;
}

function transitionClass(status: WorkOrderStatus) {
  if (status === 'CANCELED') {
    return 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100';
  }
  if (status === 'DONE') {
    return 'bg-emerald-600 text-white hover:bg-emerald-700';
  }
  if (status === 'OPEN') {
    return 'border border-slate-300 text-slate-700 hover:bg-slate-50';
  }
  return 'bg-brand-navy text-white hover:bg-brand-navyLight';
}

export function WorkOrderDetailModal({
  workOrder,
  onClose,
  onEdit,
  onDeleted,
}: {
  workOrder: WorkOrder;
  onClose: () => void;
  onEdit: (workOrder: WorkOrder) => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState(false);
  const [photoKind, setPhotoKind] = useState<'BEFORE' | 'AFTER'>('BEFORE');
  const [photoNote, setPhotoNote] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const meta = WORK_ORDER_STATUS_META[workOrder.status];
  const photos = workOrder.photos ?? [];
  const beforePhotos = photos.filter((photo) => photo.kind === 'BEFORE');
  const afterPhotos = photos.filter((photo) => photo.kind === 'AFTER');

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['work-orders'] });
    qc.invalidateQueries({ queryKey: ['quotes'] });
    qc.invalidateQueries({ queryKey: ['appointments'] });
  };

  const changeStatus = useMutation({
    mutationFn: (status: WorkOrderStatus) =>
      api.patch<WorkOrder>(`/work-orders/${workOrder.id}/status`, { status }),
    onSuccess: (_data, status) => {
      toast.success(`OS marcada como ${WORK_ORDER_STATUS_META[status].label.toLowerCase()}.`);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao alterar status.'),
  });

  const downloadPdf = useMutation({
    mutationFn: () => apiBlob(`/work-orders/${workOrder.id}/pdf`),
    onSuccess: (blob) => {
      saveBlob(blob, `os-${String(workOrder.number).padStart(4, '0')}.pdf`);
      toast.success('PDF da ordem de serviço gerado.');
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao gerar PDF.'),
  });

  const uploadPhoto = useMutation({
    mutationFn: async (payload: { file: File; kind: 'BEFORE' | 'AFTER'; note: string }) => {
      const file = await compressImage(payload.file);
      const form = new FormData();
      form.append('file', file);
      form.append('kind', payload.kind);
      if (payload.note.trim()) form.append('note', payload.note.trim());
      return apiUpload<WorkOrderPhoto>(`/work-orders/${workOrder.id}/photos`, form);
    },
    onSuccess: () => {
      toast.success('Foto adicionada à ordem de serviço.');
      setPendingPhoto(null);
      setPhotoNote('');
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao enviar foto.'),
  });

  const removePhoto = useMutation({
    mutationFn: (photoId: string) => api.del(`/work-orders/photos/${photoId}`),
    onSuccess: () => {
      toast.success('Foto removida.');
      setLightbox(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao remover foto.'),
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/work-orders/${workOrder.id}`),
    onSuccess: () => {
      toast.success('Ordem de serviço excluída.');
      invalidate();
      onDeleted();
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao excluir ordem de serviço.'),
  });

  const busy = changeStatus.isPending || downloadPdf.isPending || remove.isPending;
  const detail = workOrder.details?.[0];
  const receivable = workOrder.receivable;
  const paid = receivable
    ? receivable.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
    : 0;
  const canDelete = workOrder.status === 'OPEN' || workOrder.status === 'CANCELED';

  const nextStatuses = WORK_ORDER_TRANSITIONS[workOrder.status] ?? [];

  const stockMovements = workOrder.stockMovements ?? [];
  const consumptionCost = stockMovements.reduce(
    (sum, movement) =>
      sum +
      Math.abs(toNumber(movement.quantity)) *
        toNumber(movement.unitCost ?? movement.product.cost ?? 0),
    0,
  );

  const detailRows = detail
    ? [
        ['Tipo de estofado', detail.upholsteryType],
        ['Assentos', detail.seatsQty != null ? String(detail.seatsQty) : null],
        ['Estado geral', detail.condition],
        ['Manchas', detail.stains],
        ['Tecido', detail.fabricNotes],
        ['Produtos', detail.productsUsed],
        ['Procedimentos', detail.procedures],
      ].filter(([, value]) => value)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[94vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between rounded-t-2xl">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-ink">
                OS #{String(workOrder.number).padStart(4, '0')}
              </h2>
              <span
                className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', meta.badge)}
              >
                {meta.label}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              Criada em {formatDate(workOrder.createdAt)}
              {workOrder.quote &&
                ` • Orçamento #${String(workOrder.quote.code).padStart(4, '0')}`}
              {workOrder.executedAt && ` • Executada em ${formatDate(workOrder.executedAt)}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-md hover:bg-slate-100 text-slate-500"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="font-semibold text-ink">{workOrder.customer.name}</p>
            <p className="text-sm text-slate-600 mt-0.5">
              {[
                workOrder.customer.phone,
                workOrder.customer.whatsapp && `WhatsApp ${workOrder.customer.whatsapp}`,
              ]
                .filter(Boolean)
                .join(' • ') || 'Sem telefone cadastrado'}
            </p>
            {workOrder.customer.email && (
              <p className="text-sm text-slate-600">{workOrder.customer.email}</p>
            )}
            {addressOf(workOrder) && (
              <p className="text-xs text-slate-500 mt-1">{addressOf(workOrder)}</p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Agendado para</p>
              <p className="font-medium text-ink mt-0.5">
                {formatDateTime(workOrder.scheduledAt)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Executado em</p>
              <p className="font-medium text-ink mt-0.5">
                {workOrder.executedAt ? formatDateTime(workOrder.executedAt) : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Pagamento</p>
              <p className="font-medium text-ink mt-0.5">
                {workOrder.paymentMethod
                  ? PAYMENT_METHOD_LABEL[workOrder.paymentMethod]
                  : 'Não informado'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">Financeiro</p>
              <p className="font-medium text-ink mt-0.5">
                {receivable ? RECEIVABLE_STATUS_LABEL[receivable.status] : 'Sem lançamento'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="hidden sm:grid grid-cols-12 gap-2 bg-brand-navy text-white px-3 py-2 text-[11px] font-medium uppercase tracking-wide">
              <span className="col-span-6">Descrição</span>
              <span className="col-span-2 text-right">Qtd.</span>
              <span className="col-span-2 text-right">Unitário</span>
              <span className="col-span-2 text-right">Total</span>
            </div>
            {workOrder.items.map((item, index) => (
              <div
                key={item.id || index}
                className="grid grid-cols-12 gap-2 px-3 py-2.5 border-b border-slate-100 last:border-0 text-sm"
              >
                <div className="col-span-12 sm:col-span-6">
                  <p className="font-medium text-ink">{item.description}</p>
                  {item.upholsteryType && (
                    <p className="text-xs text-slate-500">{item.upholsteryType}</p>
                  )}
                </div>
                <div className="col-span-3 sm:col-span-2 sm:text-right text-slate-600">
                  <span className="sm:hidden text-xs text-slate-400">Qtd. </span>
                  {item.quantity}
                </div>
                <div className="col-span-3 sm:col-span-2 sm:text-right text-slate-600">
                  <span className="sm:hidden text-xs text-slate-400">Unit. </span>
                  {formatBRL(toNumber(item.unitPrice))}
                </div>
                <div className="col-span-6 sm:col-span-2 text-right font-medium text-ink">
                  {formatBRL(
                    toNumber(item.total) ||
                      toNumber(item.unitPrice) * Number(item.quantity || 0),
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Package size={14} /> Produtos utilizados
              </p>
              {stockMovements.length > 0 && (
                <span className="text-xs text-slate-600">
                  Custo:{' '}
                  <span className="font-medium text-ink">{formatBRL(consumptionCost)}</span>
                </span>
              )}
            </div>
            {stockMovements.length === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-500">
                Nenhum produto consumido. Registre saídas no Estoque vinculadas a esta OS.
              </p>
            ) : (
              stockMovements.map((movement) => (
                <div
                  key={movement.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 border-b border-slate-100 last:border-0 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">{movement.product.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {movement.type === 'IN'
                        ? 'Entrada'
                        : movement.type === 'ADJUST'
                          ? 'Ajuste'
                          : 'Consumo na OS'}
                      {movement.reason ? ` • ${movement.reason}` : ''}
                    </p>
                  </div>
                  <div className="text-right whitespace-nowrap">
                    <p className="font-medium text-ink">
                      {Math.abs(toNumber(movement.quantity)).toLocaleString('pt-BR', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        {movement.product.unit || 'un'}
                      </span>
                    </p>
                    {(movement.unitCost != null || movement.product.cost != null) && (
                      <p className="text-xs text-slate-500">
                        {formatBRL(
                          toNumber(movement.unitCost ?? movement.product.cost ?? 0),
                        )}{' '}
                        / un
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Camera size={14} /> Fotos do serviço
              </p>
              <span className="text-xs text-slate-600">{photos.length} foto(s)</span>
            </div>
            <div className="p-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                  {(['BEFORE', 'AFTER'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setPhotoKind(kind)}
                      className={cn(
                        'h-7 px-2.5 rounded-md text-xs font-medium transition-colors',
                        photoKind === kind
                          ? 'bg-brand-navy text-white'
                          : 'text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {kind === 'BEFORE' ? 'Antes' : 'Depois'}
                    </button>
                  ))}
                </div>
                <label
                  htmlFor={`photo-input-${workOrder.id}`}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                >
                  <ImagePlus size={14} /> Escolher imagem
                </label>
                <input
                  id={`photo-input-${workOrder.id}`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setPendingPhoto(file);
                    event.currentTarget.value = '';
                  }}
                />
                {pendingPhoto && (
                  <>
                    <span className="text-xs text-slate-600 truncate max-w-[150px]" title={pendingPhoto.name}>
                      {pendingPhoto.name}
                    </span>
                    <input
                      value={photoNote}
                      onChange={(event) => setPhotoNote(event.target.value)}
                      placeholder="Legenda (opcional)"
                      className="h-8 flex-1 min-w-[140px] rounded-lg border border-slate-300 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        uploadPhoto.mutate({ file: pendingPhoto, kind: photoKind, note: photoNote })
                      }
                      disabled={uploadPhoto.isPending}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-brand-navy text-white text-xs font-medium hover:bg-brand-navyLight disabled:opacity-60"
                    >
                      {uploadPhoto.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Check size={14} />
                      )}
                      Enviar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingPhoto(null)}
                      className="h-8 w-8 rounded-lg border border-slate-300 text-slate-500 hover:bg-slate-50 inline-flex items-center justify-center"
                      aria-label="Cancelar imagem"
                    >
                      <X size={14} />
                    </button>
                  </>
                )}
              </div>

              {photos.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhuma foto registrada. Adicione imagens de antes e depois para documentar o
                  serviço e enviar ao cliente.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { label: 'Antes', list: beforePhotos },
                    { label: 'Depois', list: afterPhotos },
                  ].map((group) => (
                    <div key={group.label}>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 mb-1.5">
                        {group.label} ({group.list.length})
                      </p>
                      {group.list.length === 0 ? (
                        <p className="text-xs text-slate-400">Sem fotos</p>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {group.list.map((photo) => (
                            <div
                              key={photo.id}
                              className="relative group aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                            >
                              <button
                                type="button"
                                onClick={() => setLightbox(assetUrl(photo.url))}
                                className="block h-full w-full"
                                title={photo.note || group.label}
                              >
                                <img
                                  src={assetUrl(photo.thumbnailUrl || photo.url)}
                                  alt={photo.note || group.label}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => removePhoto.mutate(photo.id)}
                                disabled={removePhoto.isPending}
                                className="absolute top-1 right-1 h-6 w-6 rounded-md bg-slate-900/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100"
                                aria-label="Remover foto"
                              >
                                <Trash2 size={12} />
                              </button>
                              {photo.note && (
                                <p className="absolute inset-x-0 bottom-0 bg-slate-900/60 text-white text-[10px] px-1 py-0.5 truncate">
                                  {photo.note}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:justify-between gap-4">
            <div className="text-sm text-slate-600 space-y-1 flex-1">
              {detailRows.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                    Detalhes técnicos
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                    {detailRows.map(([label, value]) => (
                      <div key={label} className="flex gap-1">
                        <dt className="text-slate-500 shrink-0">{label}:</dt>
                        <dd className="text-ink break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {workOrder.technicalNotes && (
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-2">
                    Observações técnicas
                  </p>
                  <p className="whitespace-pre-wrap">{workOrder.technicalNotes}</p>
                </div>
              )}
            </div>

            <div className="w-full sm:w-64 shrink-0 space-y-1.5">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span>{formatBRL(toNumber(workOrder.subtotal))}</span>
              </div>
              {toNumber(workOrder.discount) > 0 && (
                <div className="flex justify-between text-sm text-slate-600">
                  <span>Desconto</span>
                  <span>- {formatBRL(toNumber(workOrder.discount))}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="font-medium text-slate-700">Total</span>
                <span className="text-lg font-semibold text-brand-navy">
                  {formatBRL(toNumber(workOrder.total))}
                </span>
              </div>
              {paid > 0 && (
                <>
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>Pago</span>
                    <span>{formatBRL(paid)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>Saldo</span>
                    <span>{formatBRL(toNumber(receivable?.balance))}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            {nextStatuses.map((status) => (
              <button
                key={status}
                onClick={() => changeStatus.mutate(status)}
                disabled={busy}
                className={cn(
                  'inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium disabled:opacity-60',
                  transitionClass(status),
                )}
              >
                {changeStatus.isPending && changeStatus.variables === status ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  transitionIcon(status)
                )}
                {transitionLabel[status]}
              </button>
            ))}

            <button
              type="button"
              onClick={() => openWhatsApp('WORK_ORDER', workOrder.id)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-green-200 bg-green-50 text-green-700 text-sm font-medium hover:bg-green-100"
            >
              <MessageCircle size={16} /> WhatsApp
            </button>
            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => openWhatsApp('PHOTOS', workOrder.id)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-green-200 bg-white text-green-700 text-sm font-medium hover:bg-green-50"
              >
                <Camera size={16} /> Enviar fotos
              </button>
            )}
            <button
              onClick={() => downloadPdf.mutate()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              {downloadPdf.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}
              Baixar PDF
            </button>
            <button
              onClick={() => onEdit(workOrder)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              <Pencil size={16} /> Editar
            </button>
            {canDelete && (
              <button
                onClick={() => setPendingDelete(true)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 disabled:opacity-60 sm:ml-auto"
              >
                <Trash2 size={16} /> Excluir
              </button>
            )}
          </div>

          {pendingDelete && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-800">
                Excluir definitivamente a OS #{String(workOrder.number).padStart(4, '0')}?
              </p>
              <p className="text-xs text-red-700 mt-1">
                Esta ação não pode ser desfeita. OS com pagamentos registrados ou em execução não
                podem ser excluídas.
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={() => remove.mutate()}
                  disabled={remove.isPending}
                  className="h-8 px-3 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {remove.isPending && <Loader2 size={14} className="animate-spin" />}
                  Sim, excluir
                </button>
                <button
                  onClick={() => setPendingDelete(false)}
                  disabled={remove.isPending}
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
            aria-label="Fechar foto"
          >
            <X size={22} />
          </button>
          <img
            src={lightbox}
            alt="Foto da ordem de serviço"
            className="max-h-[90vh] max-w-full rounded-xl object-contain"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
