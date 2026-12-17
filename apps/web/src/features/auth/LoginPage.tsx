import { useState } from 'react'
import { Lock, Mail, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { brand } from '@/lib/utils'
import logoUrl from '@/assets/brand/logo-app.png'
import { useAuth } from '@/app/AuthContext'

export function LoginPage() {
  const [show, setShow] = useState(false)
  const [email, setEmail] = useState('admin@bragancahigieclean.com.br')
  const [password, setPassword] = useState('admin123')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      toast.error('Informe e-mail e senha.')
      return
    }
    setLoading(true)
    try {
      await login(email.trim(), password)
      toast.success('Bem-vindo!')
      navigate('/', { replace: true })
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível entrar.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-card border border-slate-200/80 p-8">
          <div className="flex flex-col items-center text-center mb-8">
            <img src={logoUrl} alt={brand.name} className="h-24 w-auto object-contain mb-4" />
            <h1 className="text-2xl font-bold text-brand-navy">{brand.name}</h1>
            <p className="text-sm text-slate-500 mt-1">Acesse o sistema de gestão</p>
          </div>

          <form className="space-y-4" onSubmit={onSubmit}>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">E-mail</span>
              <div className="mt-1 relative">
                <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="seu@email.com" className="w-full h-11 pl-10 pr-3 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue" />
              </div>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Senha</span>
              <div className="mt-1 relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={password} onChange={(e) => setPassword(e.target.value)} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Sua senha" className="w-full h-11 pl-10 pr-10 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue" />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Mostrar senha">
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <button type="submit" disabled={loading} className="w-full h-11 rounded-lg bg-brand-navy hover:bg-brand-navyLight disabled:opacity-70 text-white font-medium transition-colors inline-flex items-center justify-center gap-2">
              {loading && <Loader2 size={18} className="animate-spin" />}
              Entrar
            </button>
          </form>

          <p className="mt-6 text-xs text-center text-slate-500">
            Primeiro acesso: <span className="font-medium">admin@bragancahigieclean.com.br</span> / <span className="font-medium">admin123</span> (altere após entrar).
          </p>
        </div>
        <p className="mt-4 text-xs text-center text-slate-500">© {new Date().getFullYear()} {brand.name}</p>
      </div>
    </div>
  )
}