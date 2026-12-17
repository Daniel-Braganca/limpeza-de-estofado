import { Type } from 'class-transformer';
import {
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
import { PaymentMethod, WorkOrderStatus } from '@prisma/client';
import { WorkOrderDetailsDto } from './work-order-details.dto';
import { WorkOrderItemDto } from './work-order-item.dto';

export class CreateWorkOrderDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  quoteId?: string;

  @IsOptional()
  @IsString()
  appointmentId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de agendamento inválida.' })
  scheduledAt?: string | null;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Desconto inválido.' })
  @Min(0)
  discount?: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  technicalNotes?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkOrderItemDto)
  items?: WorkOrderItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkOrderDetailsDto)
  details?: WorkOrderDetailsDto;
}
