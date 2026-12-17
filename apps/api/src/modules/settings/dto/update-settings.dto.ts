import { Prisma } from '@prisma/client';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  tradeName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  instagram?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  cep?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  street?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  number?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  complement?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  neighborhood?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2)
  state?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  document?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  pixKey?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  paymentInfo?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  defaultTerms?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  defaultQuoteNotes?: string | null;

  @IsOptional()
  @IsObject()
  whatsappTemplates?: Prisma.InputJsonValue;
}
