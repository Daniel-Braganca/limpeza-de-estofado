import { IsObject } from 'class-validator';

export class UpdateWhatsAppTemplatesDto {
  @IsObject()
  templates!: Record<string, string>;
}
