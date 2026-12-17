import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateCustomerDto {
  @IsOptional() @IsString() @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(30)
  phone?: string;

  @IsOptional() @IsString() @MaxLength(30)
  whatsapp?: string;

  @IsOptional() @IsString() @MaxLength(20)
  cpf?: string;

  @IsOptional() @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsOptional() @IsString() @MaxLength(10)
  cep?: string;

  @IsOptional() @IsString() @MaxLength(120)
  street?: string;

  @IsOptional() @IsString() @MaxLength(20)
  number?: string;

  @IsOptional() @IsString() @MaxLength(80)
  complement?: string;

  @IsOptional() @IsString() @MaxLength(80)
  neighborhood?: string;

  @IsOptional() @IsString() @MaxLength(80)
  city?: string;

  @IsOptional() @IsString() @MaxLength(2)
  state?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}