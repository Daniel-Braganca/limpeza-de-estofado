import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class WorkOrderItemDto {
  @IsOptional()
  @IsString()
  serviceId?: string | null;

  @IsString()
  @MaxLength(180)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  upholsteryType?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9999)
  quantity: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Preço unitário inválido.' })
  @Min(0)
  unitPrice: number;
}
