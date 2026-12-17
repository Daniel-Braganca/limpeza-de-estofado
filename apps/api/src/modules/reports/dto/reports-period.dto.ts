import { IsDateString, IsOptional } from 'class-validator';

export class ReportsPeriodDto {
  @IsOptional()
  @IsDateString({}, { message: 'Data inicial inválida.' })
  from?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data final inválida.' })
  to?: string;
}
