import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AppointmentStatus } from '@prisma/client';

export class UpdateAppointmentDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data/hora inválida.' })
  startAt?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Horário final inválido.' })
  endAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(1440)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  serviceType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Valor previsto inválido.' })
  @Min(0)
  expectedValue?: number;

  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
