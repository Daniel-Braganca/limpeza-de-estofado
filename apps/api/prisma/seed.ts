import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@bragancahigieclean.com.br').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: 'Administrador', role: Role.ADMIN, active: true },
    create: {
      name: 'Administrador',
      email: adminEmail,
      passwordHash,
      role: Role.ADMIN,
      active: true,
    },
  });

  await prisma.companySettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      name: 'Bragança Higi&Clean',
      tradeName: 'Bragança Higi&Clean',
      phone: '(22) 99737-0144',
      whatsapp: '5522997370144',
      instagram: 'https://www.instagram.com/braganca_higieclean/',
      defaultTerms:
        'Serviço sujeito à avaliação prévia do estofado. Manchas antigas podem não ter remoção total. Prazo de secagem pode variar conforme ventilação e clima.',
      whatsappTemplates: {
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
      },
    },
  });

  const defaultServices = [
    { name: 'Higienização de sofá 2 lugares', category: 'Sofá', basePrice: 150 },
    { name: 'Higienização de sofá 3 lugares', category: 'Sofá', basePrice: 200 },
    { name: 'Higienização de sofá retrátil', category: 'Sofá', basePrice: 250 },
    { name: 'Higienização de colchão solteiro', category: 'Colchão', basePrice: 120 },
    { name: 'Higienização de colchão casal', category: 'Colchão', basePrice: 180 },
    { name: 'Higienização de poltrona', category: 'Poltrona', basePrice: 90 },
    { name: 'Higienização de cadeira', category: 'Cadeira', basePrice: 35 },
    { name: 'Higienização de banco automotivo', category: 'Automotivo', basePrice: 180 },
    { name: 'Impermeabilização de estofado', category: 'Impermeabilização', basePrice: 150 },
    { name: 'Limpeza de tapete', category: 'Tapete', basePrice: 100 },
  ];

  const count = await prisma.service.count();
  if (count === 0) {
    for (const [i, s] of defaultServices.entries()) {
      await prisma.service.create({ data: { ...s, sortOrder: i, active: true } });
    }
  }

  console.log('Seed concluído.');
  console.log(`Admin: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
