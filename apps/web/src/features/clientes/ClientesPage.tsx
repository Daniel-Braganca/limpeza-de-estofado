import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Pencil, Trash2, Phone, MapPin, X, Loader2, User, Contact } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatPhone } from '@/lib/utils';
import type { Customer, CustomerListResponse } from './types';

type FormState = {
  name: string; phone: string; whatsapp: string; cpf: string; email: string;
  cep: string; street: string; number: string; complement: string; neighborhood: string; city: string; state: string; notes: string;
};

const empty: FormState = { name: '', phone: '', whatsapp: '', cpf: '', email: '', cep: '', street: '', number: '', complement: '', neighborhood: '', city: '', state: '', notes: '' };

function toForm(c?: Customer | null): FormState {
  if (!c) return empty;
  return {
    name: c.name || '', phone: c.phone || '', whatsapp: c.whatsapp || '', cpf: c.cpf || '', email: c.email || '',
    cep: c.cep || '', street: c.street || '', number: c.number || '', complement: c.complement || '',
    neighborhood: c.neighborhood || '', city: c.city || '', state: c.state || '', notes: c.notes || '',
  };
}

function maskPhone(v: string) { return formatPhone(v); }
function maskCep(v: string) { const d = v.replace(/\D/g,'').slice(0,8); return d.length > 5 ? `${d.slice(0,5)}-${d.slice(5)}` : d; }
function maskCpf(v: string) { const d = v.replace(/\D/g,'').slice(0,11); return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2'); }

function pickContactPhone(contact: any) {
  const phones: string[] = Array.isArray(contact?.tel) ? contact.tel : [];
  const normalized = phones.map((p) => {
    let d = String(p || '').replace(/\D/g, '');
    if (d.length > 11 && d.startsWith('55')) d = d.slice(2); // remove código do país (BR)
    if (d.length > 11) d = d.slice(-11); // fallback: mantém DDD + número
    return d;
  });
  const mobile = normalized.find((p) => p.length === 11) || normalized.find((p) => p.length === 10);
  return mobile ? formatPhone(mobile) : '';
}

export function ClientesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<FormState>(empty);

  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['customers', debounced, page],
    queryFn: () => api.get<CustomerListResponse>(`/customers?search=${encodeURIComponent(debounced)}&page=${page}&pageSize=10`),
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload = { ...form };
      if (editing) return api.patch<Customer>(`/customers/${editing.id}`, payload);
      return api.post<Customer>('/customers', payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      qc.invalidateQueries({ queryKey: ['customers'] });
      setOpen(false); setEditing(null); setForm(empty);
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao salvar cliente.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/customers/${id}`),
    onSuccess: () => { toast.success('Cliente removido.'); qc.invalidateQueries({ queryKey: ['customers'] }); },
    onError: (e: any) => toast.error(e.message || 'Erro ao remover.'),
  });

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (c: Customer) => { setEditing(c); setForm(toForm(c)); setOpen(true); };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Nome é obrigatório.'); return; }
    save.mutate();
  };

  const set = (k: keyof FormState, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const importFromContacts = async () => {
    const picker = (navigator as any).contacts;
    if (!picker?.select) {
      toast.error('A sincronização de contatos não é suportada neste navegador. No celular, use Chrome/Android com o app instalado (PWA).');
      return;
    }
    try {
      const results = await picker.select(['name', 'tel'], { multiple: false });
      const contact = Array.isArray(results) ? results[0] : null;
      if (!contact) return;
      const name = Array.isArray(contact.name) ? (contact.name[0] || '') : '';
      const phone = pickContactPhone(contact);
      setForm((p) => ({
        ...p,
        name: p.name || name,
        phone: phone || p.phone,
        whatsapp: phone || p.whatsapp,
      }));
      toast.success('Contato importado. Confira os dados antes de salvar.');
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      toast.error('Não foi possível importar o contato.');
    }
  };

  const lookupCep = async () => {
    const cep = form.cep.replace(/\D/g, '');
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) return;
      setForm((p) => ({ ...p, street: d.logradouro || p.street, neighborhood: d.bairro || p.neighborhood, city: d.localidade || p.city, state: d.uf || p.state }));
    } catch {}
  };

  const items = data?.items || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Cadastre e gerencie seus clientes. Histórico completo ficará disponível na ficha do cliente.</p>
        </div>
        <button onClick={openNew} className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight">
          <Plus size={18} /> Novo cliente
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome ou telefone..." className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue" />
          </div>
          <div className="text-sm text-slate-500">{data ? `${data.total} cliente(s)` : ' '}</div>
        </div>

        {isLoading && <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2"><Loader2 size={18} className="animate-spin" /> Carregando clientes...</div>}
        {error && <div className="mt-4 rounded-lg bg-red-50 border border-red-200 text-red-700 p-3 text-sm">{(error as any).message || 'Erro ao carregar clientes.'}</div>}

        {!isLoading && !error && items.length === 0 && (
          <div className="py-12 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3"><User size={22} /></div>
            <p className="font-medium text-ink">Nenhum cliente encontrado</p>
            <p className="text-sm text-slate-500 mt-1">{debounced ? 'Tente outra busca.' : 'Cadastre o primeiro cliente para começar.'}</p>
          </div>
        )}

        {!isLoading && items.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-3 pr-3 font-medium">Cliente</th>
                  <th className="py-3 pr-3 font-medium">Telefone / WhatsApp</th>
                  <th className="py-3 pr-3 font-medium hidden md:table-cell">Cidade</th>
                  <th className="py-3 pr-3 font-medium hidden lg:table-cell">Endereço</th>
                  <th className="py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                    <td className="py-3 pr-3">
                      <div className="font-medium text-ink">{c.name}</div>
                      {c.email && <div className="text-xs text-slate-500">{c.email}</div>}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      <div className="flex items-center gap-1.5"><Phone size={14} className="text-slate-400" />{c.phone || c.whatsapp || '—'}</div>
                      {c.whatsapp && (
                        <a href={`https://wa.me/${c.whatsapp.replace(/\D/g,'')}`} target="_blank" rel="noreferrer" className="text-xs text-green-700 hover:underline">WhatsApp</a>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-slate-600 hidden md:table-cell">{[c.city, c.state].filter(Boolean).join('/') || '—'}</td>
                    <td className="py-3 pr-3 text-slate-600 hidden lg:table-cell">
                      <div className="flex items-start gap-1.5"><MapPin size={14} className="text-slate-400 mt-0.5" /><span className="line-clamp-1">{[c.street, c.number, c.neighborhood].filter(Boolean).join(', ') || '—'}</span></div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button onClick={() => openEdit(c)} className="p-2 rounded-md hover:bg-slate-100 text-slate-600" aria-label="Editar"><Pencil size={16} /></button>
                        <button onClick={() => { if (confirm(`Remover ${c.name}?`)) remove.mutate(c.id); }} className="p-2 rounded-md hover:bg-red-50 text-red-600" aria-label="Remover"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.pages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-500">Página {data.page} de {data.pages}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-md border border-slate-300 disabled:opacity-50">Anterior</button>
              <button disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-md border border-slate-300 disabled:opacity-50">Próxima</button>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <div className="relative w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between rounded-t-2xl">
              <div>
                <h2 className="text-lg font-semibold text-ink">{editing ? 'Editar cliente' : 'Novo cliente'}</h2>
                <p className="text-sm text-slate-500">Preencha os dados do cliente.</p>
              </div>
              <button onClick={() => setOpen(false)} className="p-2 rounded-md hover:bg-slate-100 text-slate-500"><X size={20} /></button>
            </div>
            <form onSubmit={onSubmit} className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-brand-blue/15 bg-brand-blueSoft/40 px-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">Importar do celular</p>
                  <p className="text-xs text-slate-500">Puxe nome e telefone da agenda do aparelho (inclui contatos do WhatsApp).</p>
                </div>
                <button type="button" onClick={importFromContacts} className="inline-flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-brand-blue/30 bg-white text-brand-blue text-sm font-medium hover:bg-brand-blueSoft">
                  <Contact size={16} /> Importar contato
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Nome completo *"><input value={form.name} onChange={(e)=>set('name',e.target.value)} className={inputCls} placeholder="Nome do cliente" required /></Field>
                <Field label="Telefone"><input value={form.phone} onChange={(e)=>set('phone',maskPhone(e.target.value))} className={inputCls} placeholder="(22) 99999-9999" inputMode="tel" autoComplete="tel" /></Field>
                <Field label="WhatsApp"><input value={form.whatsapp} onChange={(e)=>set('whatsapp',maskPhone(e.target.value))} className={inputCls} placeholder="(22) 99999-9999" inputMode="tel" /></Field>
                <Field label="CPF (opcional)"><input value={form.cpf} onChange={(e)=>set('cpf',maskCpf(e.target.value))} className={inputCls} placeholder="000.000.000-00" /></Field>
                <Field label="E-mail"><input value={form.email} onChange={(e)=>set('email',e.target.value)} type="email" className={inputCls} placeholder="cliente@email.com" /></Field>
                <Field label="CEP"><input value={form.cep} onChange={(e)=>set('cep',maskCep(e.target.value))} onBlur={lookupCep} className={inputCls} placeholder="00000-000" /></Field>
                <Field label="Endereço" className="sm:col-span-2"><input value={form.street} onChange={(e)=>set('street',e.target.value)} className={inputCls} placeholder="Rua / Avenida" /></Field>
                <Field label="Número"><input value={form.number} onChange={(e)=>set('number',e.target.value)} className={inputCls} placeholder="Número" /></Field>
                <Field label="Complemento"><input value={form.complement} onChange={(e)=>set('complement',e.target.value)} className={inputCls} placeholder="Apto, bloco..." /></Field>
                <Field label="Bairro"><input value={form.neighborhood} onChange={(e)=>set('neighborhood',e.target.value)} className={inputCls} placeholder="Bairro" /></Field>
                <Field label="Cidade"><input value={form.city} onChange={(e)=>set('city',e.target.value)} className={inputCls} placeholder="Cidade" /></Field>
                <Field label="Estado"><input value={form.state} onChange={(e)=>set('state',e.target.value.toUpperCase().slice(0,2))} className={inputCls} placeholder="UF" maxLength={2} /></Field>
                <Field label="Observações" className="sm:col-span-2"><textarea value={form.notes} onChange={(e)=>set('notes',e.target.value)} className={`${inputCls} min-h-[90px] py-2`} placeholder="Observações sobre o cliente..." /></Field>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setOpen(false)} className="h-10 px-4 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancelar</button>
                <button type="submit" disabled={save.isPending} className="h-10 px-5 rounded-lg bg-brand-navy text-white text-sm font-medium hover:bg-brand-navyLight disabled:opacity-70 inline-flex items-center gap-2">
                  {save.isPending && <Loader2 size={16} className="animate-spin" />} Salvar cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = "w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue";

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
    </label>
  );
}