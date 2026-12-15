import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConverterHeyzineDto {
  @ApiProperty({ example: 'Livro Pré 1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo!: string;

  @ApiProperty({
    description:
      'URL assinada do PDF no bucket flipbook_pdf do Supabase Storage. Reenvie exatamente a mesma URL para consultar o andamento.',
  })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  pdfUrl!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
