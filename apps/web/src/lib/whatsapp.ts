import { toast } from 'sonner';
import { api } from './api';

export type WhatsAppLinkType = 'QUOTE' | 'WORK_ORDER' | 'APPOINTMENT' | 'RECEIVABLE' | 'PHOTOS';

export type WhatsAppLink = {
  type: string;
  phone: string;
  message: string;
  url: string;
};

function openUrl(url: string) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Gera a mensagem no servidor (usando os modelos de Configurações) e abre o WhatsApp.
 */
export async function openWhatsApp(type: WhatsAppLinkType, id: string) {
  try {
    const data = await api.get<WhatsAppLink>(
      `/whatsapp/link?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`,
    );
    openUrl(data.url);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Não foi possível abrir o WhatsApp.');
  }
}
