import { PagbankLegadoService } from './legado.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { ConfigService } from '@nestjs/config';
import type { AbilityFactory } from '../../common/casl/ability.factory';
import type { PagbankLegadoClient } from './legado.client';

function montar() {
  const prisma = {
    formacao_lote: { findMany: jest.fn().mockResolvedValue([]) },
    formacao_venda: { findMany: jest.fn().mockResolvedValue([]) },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const cliente = {
    configurado: true,
    porReferencia: jest.fn().mockResolvedValue([]),
    detalhe: jest.fn().mockResolvedValue(null),
  };
  const config = { get: jest.fn().mockReturnValue('producao') };

  const service = new PagbankLegadoService(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
    {} as AbilityFactory,
    cliente as unknown as PagbankLegadoClient,
  );
  return { service, prisma, cliente, config };
}

describe('PagbankLegadoService.sincronizar', () => {
  afterEach(() => jest.useRealTimers());

  it('busca só lotes de evento que ainda não aconteceu — o de hoje conta', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T15:00:00.000Z'));
    const { service, prisma } = montar();

    await service.sincronizar();

    expect(prisma.formacao_lote.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          checkout_url: { contains: 'pag.ae' },
          evento: { data: { gte: new Date('2026-12-09T00:00:00.000Z') } },
        },
      }),
    );
  });

  it('"hoje" é o dia no Brasil, não em UTC: às 23h de Brasília o evento do dia ainda entra', async () => {
    // 02:00Z do dia 10 = 23:00 do dia 9 em Brasília.
    jest.useFakeTimers().setSystemTime(new Date('2026-12-10T02:00:00.000Z'));
    const { service, prisma } = montar();

    await service.sincronizar();

    expect(prisma.formacao_lote.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          checkout_url: { contains: 'pag.ae' },
          evento: { data: { gte: new Date('2026-12-09T00:00:00.000Z') } },
        },
      }),
    );
  });

  it('consulta o PagBank só para os lotes devolvidos e conta só esses links', async () => {
    const { service, prisma, cliente } = montar();
    prisma.formacao_lote.findMany.mockResolvedValue([
      {
        id: 'l-1',
        nome: '1º lote',
        checkout_url: 'https://pag.ae/823iNngga',
        vagas_por_compra: 1,
        evento_id: 'e-1',
        evento: { cidade: 'Goiânia – GO' },
      },
    ]);

    const r = await service.sincronizar();

    expect(cliente.porReferencia).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({
      executado: true,
      links: 1,
      novas: 0,
      atualizadas: 0,
    });
  });

  it('fora de produção não consulta nada', async () => {
    const { service, prisma, config } = montar();
    config.get.mockReturnValue('sandbox');

    const r = await service.sincronizar();

    expect(r.executado).toBe(false);
    expect(prisma.formacao_lote.findMany).not.toHaveBeenCalled();
  });
});
