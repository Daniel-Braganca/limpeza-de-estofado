import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export const RECEIVABLE_FILTERS = [
  'PENDING',
  'PARTIAL',
  'PAID',
  'CANCELED',
  'OVERDUE',
] as const;

export type ReceivableFilter = (typeof RECEIVABLE_FILTERS)[number];

export class ListReceivablesDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(RECEIVABLE_FILTERS)
  status?: ReceivableFilter;

  @IsOptional()
  @IsDateString()
  dueFrom?: string;

  @IsOptional()
  @IsDateString()
  dueTo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
