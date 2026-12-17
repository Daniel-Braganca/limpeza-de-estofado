export type WhatsAppTemplateKey =
  | 'quote'
  | 'workOrder'
  | 'appointment'
  | 'receivable'
  | 'photos';

export const DEFAULT_WHATSAPP_TEMPLATES: Record<WhatsAppTemplateKey, string> = {
  quote:
    'Olá {cliente}! Segue o orçamento #{numero} da {empresa} no valor de {valor}. Qualquer dúvida, estou à disposição. 😊',
  workOrder:
    'Olá {cliente}! Sua ordem de serviço #{numero} está {status}. Valor: {valor}. Previsão: {data} às {hora}. Qualquer dúvida, estou à disposição.',
  appointment:
    'Olá {cliente}! Confirmando seu agendamento na {empresa} para {data} às {hora}. Serviço: {servico}. Até lá!',
  receivable:
    'Olá {cliente}! Lembrete do pagamento de {valor} referente à OS #{numero}, com vencimento em {vencimento}. Chave Pix: {pix}. Obrigado!',
  photos:
    'Olá {cliente}! Registramos o antes e depois do serviço da OS #{numero}. Seguem as fotos do resultado. Obrigado pela confiança! 😊',
};

export const WHATSAPP_TEMPLATE_LABELS: Record<WhatsAppTemplateKey, string> = {
  quote: 'Orçamento',
  workOrder: 'Ordem de serviço',
  appointment: 'Agendamento',
  receivable: 'Cobrança / lembrete',
  photos: 'Fotos do serviço',
};

export function normalizeWhatsAppTemplates(value: unknown) {
  const stored =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const result = { ...DEFAULT_WHATSAPP_TEMPLATES };
  for (const key of Object.keys(DEFAULT_WHATSAPP_TEMPLATES) as WhatsAppTemplateKey[]) {
    const current = stored[key];
    if (typeof current === 'string' && current.trim()) result[key] = current;
  }
  return result;
}
