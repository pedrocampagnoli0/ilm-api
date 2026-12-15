import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ASYNC_URL = 'https://heyzine.com/api1/async';
const TIMEOUT_MS = 30_000;

export type HeyzineState = 'started' | 'processed' | 'failed';

export interface HeyzineConversion {
  state: HeyzineState;
  /** URL pública do flipbook (src do iframe). Só é confiável com state = processed. */
  url: string | null;
}

/**
 * Conversão de PDF em flipbook pela API do Heyzine (https://heyzine.com/developers).
 * POST /api1/async inicia a conversão; repetir a chamada com os MESMOS parâmetros devolve o
 * estado atual — por isso o corpo aqui é determinístico para um dado (pdfUrl, titulo).
 */
@Injectable()
export class HeyzineClient {
  private readonly logger = new Logger(HeyzineClient.name);

  constructor(private readonly config: ConfigService) {}

  async converter(pdfUrl: string, titulo: string): Promise<HeyzineConversion> {
    const clientId = this.config.get<string>('HEYZINE_CLIENT_ID');
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Integração com o Heyzine não configurada (HEYZINE_CLIENT_ID ausente na API).',
      );
    }
    const template = this.config.get<string>('HEYZINE_TEMPLATE_ID');

    let res: Response;
    try {
      res = await fetch(ASYNC_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          pdf: pdfUrl,
          client_id: clientId,
          title: titulo,
          // Material do ILM: o leitor não baixa o PDF original.
          download: false,
          ...(template ? { template } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      this.logger.warn(`Heyzine inacessível: ${(e as Error).message}`);
      throw new BadGatewayException(
        'Não foi possível falar com o Heyzine. Tente de novo.',
      );
    }

    const texto = await res.text();
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(texto) as Record<string, unknown>;
    } catch {
      // resposta não-JSON: tratada abaixo como erro
    }

    if (!res.ok || body.success === false) {
      this.logger.warn(`Heyzine ${res.status}: ${texto.slice(0, 300)}`);
      const msg =
        typeof body.msg === 'string' ? body.msg : `HTTP ${res.status}`;
      throw new BadGatewayException(`O Heyzine recusou a conversão: ${msg}`);
    }

    const state = body.state;
    if (state !== 'started' && state !== 'processed' && state !== 'failed') {
      this.logger.warn(
        `Heyzine devolveu resposta inesperada: ${texto.slice(0, 300)}`,
      );
      throw new BadGatewayException(
        'O Heyzine devolveu uma resposta inesperada.',
      );
    }
    return { state, url: typeof body.url === 'string' ? body.url : null };
  }
}
