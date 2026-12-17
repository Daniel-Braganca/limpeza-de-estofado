import type { LucideIcon } from 'lucide-react'
import { Wrench } from 'lucide-react'

export function PlaceholderPage({ title, description, icon: Icon = Wrench }: { title: string; description: string; icon?: LucideIcon }) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-brand-blueLight text-brand-blue flex items-center justify-center shrink-0">
            <Icon size={24} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-ink">{title}</h2>
            <p className="mt-1 text-slate-600 max-w-2xl">{description}</p>
            <div className="mt-4 inline-flex items-center rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 text-xs font-medium">
              Módulo planejado — será implementado nas próximas etapas
            </div>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {['Listagem e busca', 'Cadastro com validação', 'Integração com banco'].map((item) => (
            <div key={item} className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 text-sm text-slate-600">
              {item}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
