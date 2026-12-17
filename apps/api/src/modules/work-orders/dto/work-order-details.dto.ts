import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class WorkOrderDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  upholsteryType?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  seatsQty?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  condition?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  stains?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  fabricNotes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  productsUsed?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  procedures?: string | null;
}
