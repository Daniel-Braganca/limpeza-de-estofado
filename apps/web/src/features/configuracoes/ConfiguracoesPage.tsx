import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ImagePlus, Loader2, RotateCcw, Save, Settings2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiUpload, assetUrl, API_ORIGIN } from '@/lib/api';
import { compressImage } from '@/lib/images';
import { cn } from '@/lib/utils';
import fallbackLogo from '@/assets/brand/logo-app.png';

type Settings = {
  id: string;
  name: string;
  tradeName?: string | null;
  logoUrl?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  instagram?: string | null;
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  document?: string | null;
  pixKey?: string | null;
  paymentInfo?: string | null;
  defaultTerms?: string | null;
  defaultQuoteNotes?: string | null;
};

type TemplatesResponse = {
  templates: Record<string, string>;
  defaults: Record<string, string>;
  labels: Record<string, string>;
};

const FORM_FIELDS = [
  'name',
  'tradeName',
  'phone',
  'whatsapp',
  'email',
  'instagram',
  'cep',
  'street',
  'number',
  'complement',
  'neighborhood',
  'city',
  'state',
  'document',
  'pixKey',
  'paymentInfo',
  'defaultTerms',
  'defaultQuoteNotes',
] as const;

type FormField = (typeof FORM_FIELDS)[number];
type SettingsForm = Record<FormField, string>;

const EMPTY_FORM: SettingsForm = Object.fromEntries(
  FORM_FIELDS.map((field) => [field, '']),
) as SettingsForm;

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue';
const labelCls = 'block text-xs font-medium text-slate-600 mb-1';
const textareaCls = `${inputCls} h-auto min-h-[80px] py-2`;

const TEMPLATE_VARIABLES = [
  '{cliente}',
  '{empresa}',
  '{numero}',
  '{valor}',
  '{data}',
  '{hora}',
  '{status}',
  '{servico}',
  '{vencimento}',
  '{pix}',
  '{endereco}',
];

const TEMPLATE_KEYS = ['quote', 'workOrder', 'appointment', 'receivable', 'photos'];

export function ConfiguracoesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<SettingsForm>(EMPTY_FORM);
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<Settings>('/settings'),
  });

  const templatesQuery = useQuery({
    queryKey: ['whatsapp-templates'],
    queryFn: () => api.get<TemplatesResponse>('/whatsapp/templates'),
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    const data = settingsQuery.data;
    setForm(
      Object.fromEntries(
        FORM_FIELDS.map((field) => [field, (data[field] as string | null | undefined) ?? '']),
      ) as SettingsForm,
    );
  }, [settingsQuery.data]);

  useEffect(() => {
    if (!templatesQuery.data) return;
    setTemplates(templatesQuery.data.templates);
  }, [templatesQuery.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Informe o nome da empresa.');
      return api.patch<Settings>(
        '/settings',
        Object.fromEntries(
          FORM_FIELDS.map((field) => [field, form[field].trim() || null]),
        ),
      );
    },
    onSuccess: () => {
      toast.success('Configurações salvas.');
      qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar configurações.'),
  });

  const uploadLogo = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.append('file', await compressImage(file));
      return apiUpload<Settings>('/settings/logo', data);
    },
    onSuccess: () => {
      toast.success('Logo atualizada.');
      setLogoFile(null);
      qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao enviar logo.'),
  });

  const removeLogo = useMutation({
    mutationFn: () => api.del<Settings>('/settings/logo'),
    onSuccess: () => {
      toast.success('Logo personalizada removida.');
      qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao remover logo.'),
  });

  const saveTemplates = useMutation({
    mutationFn: () => api.patch<TemplatesResponse>('/whatsapp/templates', { templates }),
    onSuccess: () => {
      toast.success('Modelos de mensagem salvos.');
      qc.invalidateQueries({ queryKey: ['whatsapp-templates'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Erro ao salvar modelos.'),
  });

  const logoUrl = settingsQuery.data?.logoUrl;
  const logoPreview = useMemo(
    () => (logoUrl ? assetUrl(logoUrl) : fallbackLogo),
    [logoUrl],
  );

  if (settingsQuery.isLoading) {
    return (
      <div className="py-16 text-center text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin" size={18} /> Carregando configurações...
      </div>
    );
  }

  if (settingsQuery.error || !settingsQuery.data) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 p-4 text-sm">
        Não foi possível carregar as configurações.{' '}
        {(settingsQuery.error as Error)?.message || ''}
      </div>
    );
  }

  const set = (field: FormField, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Dados da empresa</h2>
          <p className="text-sm text-slate-500">
            Essas informações aparecem nos PDFs, mensagens de WhatsApp e no aplicativo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-60"
        >
          {save.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Salvar alterações
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="space-y-6 xl:col-span-2">
          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Building2 size={18} className="text-brand-blue" />
              <h3 className="font-semibold text-ink">Identificação</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className={labelCls}>Nome da empresa *</span>
                <input value={form.name} onChange={(e) => set('name', e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Nome fantasia</span>
                <input value={form.tradeName} onChange={(e) => set('tradeName', e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Telefone</span>
                <input value={form.phone} onChange={(e) => set('phone', e.target.value)} className={inputCls} placeholder="(22) 99737-0144" />
              </label>
              <label className="block">
                <span className={labelCls}>WhatsApp (somente números com DDD)</span>
                <input value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} className={inputCls} placeholder="5522997370144" />
              </label>
              <label className="block">
                <span className={labelCls}>E-mail</span>
                <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Instagram</span>
                <input value={form.instagram} onChange={(e) => set('instagram', e.target.value)} className={inputCls} placeholder="https://instagram.com/..." />
              </label>
              <label className="block sm:col-span-2">
                <span className={labelCls}>CNPJ / CPF</span>
                <input value={form.document} onChange={(e) => set('document', e.target.value)} className={inputCls} />
              </label>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings2 size={18} className="text-brand-blue" />
              <h3 className="font-semibold text-ink">Endereço</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
              <label className="block col-span-2">
                <span className={labelCls}>CEP</span>
                <input value={form.cep} onChange={(e) => set('cep', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-2 sm:col-span-4">
                <span className={labelCls}>Rua</span>
                <input value={form.street} onChange={(e) => set('street', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-1">
                <span className={labelCls}>Número</span>
                <input value={form.number} onChange={(e) => set('number', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-1 sm:col-span-2">
                <span className={labelCls}>Complemento</span>
                <input value={form.complement} onChange={(e) => set('complement', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-2 sm:col-span-3">
                <span className={labelCls}>Bairro</span>
                <input value={form.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-2 sm:col-span-3">
                <span className={labelCls}>Cidade</span>
                <input value={form.city} onChange={(e) => set('city', e.target.value)} className={inputCls} />
              </label>
              <label className="block col-span-1">
                <span className={labelCls}>UF</span>
                <input value={form.state} onChange={(e) => set('state', e.target.value.toUpperCase().slice(0, 2))} className={inputCls} />
              </label>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings2 size={18} className="text-brand-blue" />
              <h3 className="font-semibold text-ink">Financeiro e documentos</h3>
            </div>
            <div className="space-y-4">
              <label className="block">
                <span className={labelCls}>Chave Pix</span>
                <input value={form.pixKey} onChange={(e) => set('pixKey', e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Informações de pagamento</span>
                <textarea value={form.paymentInfo} onChange={(e) => set('paymentInfo', e.target.value)} className={textareaCls} placeholder="Formas aceitas, dados bancários..." />
              </label>
              <label className="block">
                <span className={labelCls}>Termos padrão dos orçamentos</span>
                <textarea value={form.defaultTerms} onChange={(e) => set('defaultTerms', e.target.value)} className={textareaCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Observações padrão dos orçamentos</span>
                <textarea value={form.defaultQuoteNotes} onChange={(e) => set('defaultQuoteNotes', e.target.value)} className={textareaCls} />
              </label>
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
            <h3 className="font-semibold text-ink">Logo da empresa</h3>
            <p className="text-xs text-slate-500 mt-1">
              Usada no app e nos PDFs de orçamento e ordem de serviço.
            </p>
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 h-36 flex items-center justify-center p-3">
              <img
                src={logoPreview}
                alt="Logo da empresa"
                className="max-h-full max-w-full object-contain"
                onError={(event) => {
                  event.currentTarget.src = fallbackLogo;
                }}
              />
            </div>
            <div className="mt-3 space-y-2">
              <label
                htmlFor="company-logo"
                className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ImagePlus size={16} /> Escolher imagem
              </label>
              <input
                id="company-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => {
                  setLogoFile(event.target.files?.[0] ?? null);
                  event.currentTarget.value = '';
                }}
              />
              {logoFile && (
                <p className="text-xs text-slate-600 truncate">{logoFile.name}</p>
              )}
              <button
                type="button"
                onClick={() => logoFile && uploadLogo.mutate(logoFile)}
                disabled={!logoFile || uploadLogo.isPending}
                className={cn(
                  'w-full h-10 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight inline-flex items-center justify-center gap-2',
                  (!logoFile || uploadLogo.isPending) && 'opacity-60 cursor-not-allowed',
                )}
              >
                {uploadLogo.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                Enviar logo
              </button>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => removeLogo.mutate()}
                  disabled={removeLogo.isPending}
                  className="w-full h-9 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 size={14} /> Remover logo personalizada
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-3 break-all">{API_ORIGIN}</p>
          </section>

          <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
            <h3 className="font-semibold text-ink">Resumo</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Empresa</dt>
                <dd className="font-medium text-ink text-right">{form.tradeName || form.name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">WhatsApp</dt>
                <dd className="font-medium text-ink text-right">{form.whatsapp || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Cidade</dt>
                <dd className="font-medium text-ink text-right">
                  {[form.city, form.state].filter(Boolean).join('/') || '—'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      <section className="bg-white rounded-xl border border-slate-200/80 shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink">Modelos de mensagem do WhatsApp</h3>
            <p className="text-sm text-slate-500">
              Personalize as mensagens enviadas pelos botões de WhatsApp do sistema.
            </p>
          </div>
          <button
            type="button"
            onClick={() => saveTemplates.mutate()}
            disabled={saveTemplates.isPending}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-60"
          >
            {saveTemplates.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Salvar modelos
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {TEMPLATE_VARIABLES.map((variable) => (
            <code
              key={variable}
              className="text-[11px] px-1.5 py-0.5 rounded bg-brand-blueLight text-brand-navy"
            >
              {variable}
            </code>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {TEMPLATE_KEYS.map((key) => (
            <div key={key}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className={labelCls}>
                  {templatesQuery.data?.labels?.[key] || key}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTemplates((current) => ({
                      ...current,
                      [key]: templatesQuery.data?.defaults?.[key] ?? '',
                    }))
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-brand-blue"
                  title="Restaurar mensagem padrão"
                >
                  <RotateCcw size={12} /> Padrão
                </button>
              </div>
              <textarea
                value={templates[key] ?? ''}
                onChange={(event) =>
                  setTemplates((current) => ({ ...current, [key]: event.target.value }))
                }
                className={textareaCls}
                rows={4}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
