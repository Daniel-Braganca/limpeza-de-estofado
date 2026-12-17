import { PhotoKind } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class UpdatePhotoDto {
  @IsOptional()
  @IsEnum(PhotoKind)
  kind?: PhotoKind;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsDateString({}, { message: 'Data da foto inválida.' })
  takenAt?: string | null;
}
