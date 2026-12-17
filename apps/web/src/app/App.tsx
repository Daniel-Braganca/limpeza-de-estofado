import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ClientesPage } from '@/features/clientes/ClientesPage'
import { AgendaPage } from '@/features/agenda/AgendaPage'
import { OrcamentosPage } from '@/features/orcamentos/OrcamentosPage'
import { OrdensServicoPage } from '@/features/ordens-servico/OrdensServicoPage'
import { ServicosPage } from '@/features/servicos/ServicosPage'
import { FinanceiroPage } from '@/features/financeiro/FinanceiroPage'
import { DespesasPage } from '@/features/despesas/DespesasPage'
import { EstoquePage } from '@/features/estoque/EstoquePage'
import { RelatoriosPage } from '@/features/relatorios/RelatoriosPage'
import { ConfiguracoesPage } from '@/features/configuracoes/ConfiguracoesPage'
import { useAuth } from './AuthContext'
import type { ReactNode } from 'react'

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center">
      <div className="text-sm text-slate-500">Carregando...</div>
    </div>
  )
}

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function PublicOnly() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (user) return <Navigate to="/" replace />
  return <LoginPage />
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly />} />
      <Route path="/" element={<Protected><AppLayout /></Protected>}>
        <Route index element={<DashboardPage />} />
        <Route path="agenda" element={<AgendaPage />} />
        <Route path="clientes" element={<ClientesPage />} />
        <Route path="orcamentos" element={<OrcamentosPage />} />
        <Route path="ordens-servico" element={<OrdensServicoPage />} />
        <Route path="servicos" element={<ServicosPage />} />
        <Route path="financeiro" element={<FinanceiroPage />} />
        <Route path="despesas" element={<DespesasPage />} />
        <Route path="estoque" element={<EstoquePage />} />
        <Route path="relatorios" element={<RelatoriosPage />} />
        <Route path="configuracoes" element={<ConfiguracoesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
