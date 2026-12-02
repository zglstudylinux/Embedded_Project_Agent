import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/auth.guard';
import { KnowledgeService } from './knowledge.service';
import { MAX_UPLOAD_BYTES } from '../content/zip.service';

@Controller('admin/knowledge')
@Roles('admin')
export class KnowledgeController {
  constructor(private readonly service: KnowledgeService) {}

  @Get('bases')
  listBases() {
    return this.service.listBases();
  }

  @Get('documents')
  listDocuments(@Query('kb') kb?: string, @Query('status') status?: string) {
    return this.service.listDocuments({ kbSlug: kb, status });
  }

  @Post('documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 200 * 1024 * 1024 } }))
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('kb') kb: string,
    @Body('kind') kind: string,
    @Body('tags') tags: string | undefined,
    @Req() req: { user: { sub: string } },
  ) {
    return this.service.upload({
      file,
      kbSlug: kb,
      kind,
      tags: tags ? tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      uploadedById: req.user.sub,
    });
  }

  @Post('documents/:id/reindex')
  reindex(@Param('id') id: string) {
    return this.service.reindex(id);
  }

  @Delete('documents/:id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Get('health')
  health() {
    return this.service.health();
  }
}

export { MAX_UPLOAD_BYTES };
