import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { StockMovementType } from '@prisma/client';

export class CreateMovementDto {
  @IsEnum(StockMovementType)
  type!: StockMovementType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  quantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  unitCost?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  workOrderId?: string | null;
}
