import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { ContentType, PublishStatus } from '@prisma/client';
import { Public, Roles, type AuthedRequest } from '../auth/auth.guard';
import { ContentService } from './content.service';
import { extractMarkdownFiles, MAX_UPLOAD_BYTES } from './zip.service';

const VALID_TYPES = ['roadmap', 'article', 'interview'] as const;

function assertType(value: string): asserts value is ContentType {
  if (!VALID_TYPES.includes(value as ContentType)) {
    throw new BadRequestException(`type 必须是 ${VALID_TYPES.join(' / ')}`);
  }
}

@Controller('content')
export class ContentController {
  constructor(private readonly service: ContentService) {}

  // 前台公开接口：内容中心对未登录用户可见
  @Public()
  @Get(':type')
  list(
    @Param('type') type: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    assertType(type);
    return this.service.list({
      type,
      q,
      category,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Public()
  @Get(':type/categories')
  categories(@Param('type') type: string) {
    assertType(type);
    return this.service.categories(type);
  }

  @Public()
  @Get(':type/:slug')
  detail(@Param('type') type: string, @Param('slug') slug: string) {
    assertType(type);
    return this.service.detail(type, slug);
  }

  // ---------------- 管理端 ----------------

  @Roles('admin')
  @Post('admin/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async uploadSingle(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('未收到文件');

    if (file.originalname.toLowerCase().endsWith('.zip')) {
      const extracted = await extractMarkdownFiles(file.buffer);
      return this.service.uploadMany(extracted);
    }

    return this.service.upload(file.buffer.toString('utf8'), file.originalname);
  }

  @Roles('admin')
  @Post('admin/upload-batch')
  @UseInterceptors(
    FilesInterceptor('files', 50, { limits: { fileSize: MAX_UPLOAD_BYTES } }),
  )
  async uploadBatch(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files?.length) throw new BadRequestException('未收到文件');
    return this.service.uploadMany(
      files
        .filter((f) => f.originalname.toLowerCase().endsWith('.md'))
        .map((f) => ({ content: f.buffer.toString('utf8'), name: f.originalname })),
    );
  }

  @Roles('admin')
  @Patch('admin/:type/:slug/status')
  updateStatus(
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Body('status') status: PublishStatus,
  ) {
    assertType(type);
    return this.service.updateStatus(type, slug, status);
  }

  @Roles('admin')
  @Patch('admin/:type/:slug/cover')
  setCover(
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Body('coverUrl') coverUrl: string,
  ) {
    assertType(type);
    return this.service.setCover(type, slug, coverUrl);
  }

  @Roles('admin')
  @Delete('admin/:type/:slug')
  remove(@Param('type') type: string, @Param('slug') slug: string) {
    assertType(type);
    return this.service.remove(type, slug);
  }
}
