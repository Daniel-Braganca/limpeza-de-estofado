import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { imageUploadOptions } from '../../common/storage';
import { CreatePhotoDto } from './dto/create-photo.dto';
import { UpdatePhotoDto } from './dto/update-photo.dto';
import { PhotosService } from './photos.service';

type AuthUser = { id: string; name?: string; email?: string };

@Controller('work-orders')
export class PhotosController {
  constructor(private readonly service: PhotosService) {}

  @Get(':id/photos')
  list(@Param('id') id: string) {
    return this.service.list(id);
  }

  @Post(':id/photos')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  create(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: CreatePhotoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(id, file, dto, user?.id);
  }

  @Patch('photos/:photoId')
  update(@Param('photoId') photoId: string, @Body() dto: UpdatePhotoDto) {
    return this.service.update(photoId, dto);
  }

  @Delete('photos/:photoId')
  remove(@Param('photoId') photoId: string) {
    return this.service.remove(photoId);
  }
}
