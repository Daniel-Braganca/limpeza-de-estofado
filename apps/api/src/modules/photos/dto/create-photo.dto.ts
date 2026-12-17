import { PhotoKind } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreatePhotoDto {
  @IsOptional()
  @IsEnum(PhotoKind)
  kind?: PhotoKind;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data da foto inválida.' })
  takenAt?: string;
}
