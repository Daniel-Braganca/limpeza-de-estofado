import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export const PRODUCT_STATUSES = ['ACTIVE', 'INACTIVE', 'ALL'] as const;
export const PRODUCT_STOCK_FILTERS = ['ALL', 'LOW', 'OUT'] as const;

export class ListProductsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsIn(PRODUCT_STATUSES)
  status?: (typeof PRODUCT_STATUSES)[number];

  @IsOptional()
  @IsIn(PRODUCT_STOCK_FILTERS)
  stock?: (typeof PRODUCT_STOCK_FILTERS)[number];

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  allCategories?: boolean;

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
