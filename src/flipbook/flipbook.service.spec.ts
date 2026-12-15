import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BUCKET_PDF, FlipbookService } from './flipbook.service';

const SUPABASE = 'https://proj.supabase.co';
const PDF = `${SUPABASE}/storage/v1/object/sign/${BUCKET_PDF}/abc/livro.pdf?token=t`;
const URL_FLIP = 'https://heyzine.com/flip-book/abc123.html';
const user = { id: 'u1', perfil: 'administrador' } as any;

function make(opts: { admin?: boolean; heyzine?: any; flipbook?: any } = {}) {
  const flipbook = {
    findFirst: jest.fn().mockResolvedValue(null),
    create: jest
      .fn()
      .mockImplementation(({ data }) => Promise.resolve({ id: 'f1', ...data })),
    ...opts.flipbook,
  };
  const converter = jest
    .fn()
    .mockResolvedValue(opts.heyzine ?? { state: 'processed', url: URL_FLIP });
  const service = new FlipbookService(
    { flipbook } as any,
    { createForUser: () => ({ can: () => opts.admin ?? true }) } as any,
    { getOrThrow: () => `${SUPABASE}/` } as any,
    { converter } as any,
  );
  return { service, flipbook, converter };
}

describe('FlipbookService.converterHeyzine', () => {
  it('nega quem não é ilm/administrador', async () => {
    const { service, converter } = make({ admin: false });
    await expect(
      service.converterHeyzine(user, { titulo: 'L', pdfUrl: PDF }),
    ).rejects.toThrow(ForbiddenException);
    expect(converter).not.toHaveBeenCalled();
  });

  it.each([
    'https://evil.example.com/livro.pdf',
    `${SUPABASE}/storage/v1/object/sign/outro_bucket/livro.pdf?token=t`,
    `${SUPABASE}.evil.com/storage/v1/object/sign/${BUCKET_PDF}/livro.pdf`,
  ])('rejeita URL fora do bucket: %s', async (pdfUrl) => {
    const { service, converter } = make();
    await expect(
      service.converterHeyzine(user, { titulo: 'L', pdfUrl }),
    ).rejects.toThrow(BadRequestException);
    expect(converter).not.toHaveBeenCalled();
  });

  it.each(['started', 'failed'])(
    'state %s não cadastra nada',
    async (state) => {
      const { service, flipbook } = make({ heyzine: { state, url: URL_FLIP } });
      expect(
        await service.converterHeyzine(user, { titulo: 'L', pdfUrl: PDF }),
      ).toEqual({
        data: { state, flipbook: null },
      });
      expect(flipbook.create).not.toHaveBeenCalled();
    },
  );

  it('processed cadastra o flipbook com o título aparado', async () => {
    const { service, flipbook, converter } = make();
    const r = await service.converterHeyzine(user, {
      titulo: '  Livro 1  ',
      pdfUrl: PDF,
    });
    expect(converter).toHaveBeenCalledWith(PDF, 'Livro 1');
    expect(flipbook.create).toHaveBeenCalledWith({
      data: { titulo: 'Livro 1', url: URL_FLIP, ativo: true },
    });
    expect(r.data).toMatchObject({
      state: 'processed',
      flipbook: { id: 'f1', url: URL_FLIP },
    });
  });

  it('processed de novo devolve a linha existente sem duplicar', async () => {
    const existente = {
      id: 'f0',
      titulo: 'Livro 1',
      url: URL_FLIP,
      ativo: true,
    };
    const { service, flipbook } = make({
      flipbook: { findFirst: jest.fn().mockResolvedValue(existente) },
    });
    const r = await service.converterHeyzine(user, {
      titulo: 'Livro 1',
      pdfUrl: PDF,
    });
    expect(flipbook.create).not.toHaveBeenCalled();
    expect(r.data.flipbook).toBe(existente);
  });
});
