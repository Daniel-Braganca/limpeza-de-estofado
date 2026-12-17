import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod, QuoteStatus } from '@prisma/client';

export class QuoteItemDto {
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

export class CreateQuoteDto {
  @IsString()
  customerId: string;

  @IsOptional()
  @IsDateString({}, { message: 'Validade inválida.' })
  validUntil?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Desconto inválido.' })
  @Min(0)
  discount?: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  expectedPaymentMethod?: PaymentMethod | null;

  @IsOptional()
  @IsEnum(QuoteStatus)
  status?: QuoteStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  terms?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'Adicione pelo menos um item ao orçamento.' })
  @ValidateNested({ each: true })
  @Type(() => QuoteItemDto)
  items: QuoteItemDto[];
}
