import { IsDateString, IsOptional } from 'class-validator';

export class UpdateReceivableDto {
  @IsOptional()
  @IsDateString()
  dueDate?: string | null;
}
