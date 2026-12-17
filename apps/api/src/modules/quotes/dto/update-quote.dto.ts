import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod, QuoteStatus } from '@prisma/client';
import { QuoteItemDto } from './create-quote.dto';

export class UpdateQuoteDto {
  @IsOptional()
  @IsString()
  customerId?: string;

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

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Adicione pelo menos um item ao orçamento.' })
  @ValidateNested({ each: true })
  @Type(() => QuoteItemDto)
  items?: QuoteItemDto[];
}
