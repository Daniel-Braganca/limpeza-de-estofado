import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, CalendarDays, Users, FileText, ClipboardList, Sparkles,
  Wallet, Receipt, Package, BarChart3, Settings, Menu, X, LogOut, Plus
} from 'lucide-react'
import { useState } from 'react'
import { cn, brand } from '@/lib/utils'
import logoUrl from '@/assets/brand/logo-app.png'
import { useAuth } from '@/app/AuthContext'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/orcamentos', label: 'Orçamentos', icon: FileText },
  { to: '/ordens-servico', label: 'Ordens de Serviço', icon: ClipboardList },
  { to: '/servicos', label: 'Serviços', icon: Sparkles },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/despesas', label: 'Despesas', icon: Receipt },
  { to: '/estoque', label: 'Produtos e Estoque', icon: Package },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-3', compact && 'gap-2')}>
      <div className={cn('bg-white rounded-lg p-1 shrink-0', compact ? 'h-9 w-9' : 'h-11 w-11')}>
        <img src={logoUrl} alt={brand.name} className="h-full w-full object-contain" />
      </div>
      <div>
        <div className="font-semibold text-white leading-tight text-[15px]">{brand.name}</div>
        {!compact && <div className="text-[11px] text-blue-100/80">Gestão de higienização</div>}
      </div>
    </div>
  )
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { user, logout } = useAuth()
  const current = nav.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) || nav[0]
  const initials = (user?.name || 'A').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

  return (
    <div className="min-h-screen bg-brand-bg text-ink">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-[280px] lg:flex-col bg-brand-navy text-white border-r border-white/10">
        <div className="h-20 px-6 flex items-center border-b border-white/10">
          <Brand />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {nav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive ? 'bg-white/12 text-white shadow-sm' : 'text-blue-100/85 hover:bg-white/8 hover:text-white'
                  )
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
        <div className="p-4 border-t border-white/10">
          <div className="px-3 py-2 text-xs text-blue-100/70 truncate">Usuário: {user?.name || '—'}</div>
          <button onClick={logout} className="mt-1 w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-blue-100/85 hover:bg-white/8 hover:text-white">
            <LogOut size={18} /> Sair
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[290px] bg-brand-navy text-white flex flex-col safe-top safe-bottom">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <Brand compact />
              <button onClick={() => setMobileOpen(false)} className="p-2 rounded-md hover:bg-white/10" aria-label="Fechar menu">
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {nav.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium',
                        isActive ? 'bg-white/12 text-white' : 'text-blue-100/85 hover:bg-white/8 hover:text-white'
                      )
                    }
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm text-blue-100/85 hover:bg-white/8 hover:text-white">
                <LogOut size={18} /> Sair
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="lg:pl-[280px] min-h-screen flex flex-col">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200/80 safe-top">
          <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:bg-slate-100" onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
                <Menu size={22} />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold text-ink leading-tight">{current.label}</h1>
                <p className="hidden sm:block text-xs text-slate-500">{brand.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`https://wa.me/${brand.whatsapp}`}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-brand-navy bg-brand-blueLight hover:bg-blue-100 transition-colors"
              >
                WhatsApp
              </a>
              <div className="h-9 w-9 rounded-full bg-brand-navy text-white flex items-center justify-center text-sm font-semibold" title={user?.name || 'Usuário'}>
                {initials}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6">
          <Outlet />
        </main>

        {/* Mobile bottom nav (principais) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-bottom">
          <div className="grid grid-cols-5 h-16">
            {[
              { to: '/', label: 'Início', icon: LayoutDashboard, end: true },
              { to: '/agenda', label: 'Agenda', icon: CalendarDays },
              { to: '/clientes', label: 'Clientes', icon: Users },
              { to: '/orcamentos', label: 'Orçamentos', icon: FileText },
              { to: '/financeiro', label: 'Financeiro', icon: Wallet },
            ].map((item) => {
              const Icon = item.icon
              const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
              return (
                <NavLink key={item.to} to={item.to} end={item.end} className={cn('flex flex-col items-center justify-center gap-1 text-[11px] font-medium', active ? 'text-brand-blue' : 'text-slate-500')}>
                  <Icon size={20} />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </nav>

        {/* Mobile quick action */}
        <NavLink to="/agenda" className="lg:hidden fixed right-4 bottom-20 z-40 h-14 w-14 rounded-full bg-brand-navy text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform" aria-label="Novo agendamento">
          <Plus size={26} />
        </NavLink>
      </div>
    </div>
  )
}