import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RadarProgressaoQueryDto {
  @ApiProperty()
  @IsUUID()
  municipio_id!: string;

  @ApiPropertyOptional({ example: 2026, description: 'Padrão: ano corrente' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2020)
  @Max(2100)
  ano?: number;
}
