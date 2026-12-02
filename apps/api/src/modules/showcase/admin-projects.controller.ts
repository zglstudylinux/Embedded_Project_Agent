import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUrl, Length } from 'class-validator';
import { Public, Roles } from '../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

class CreateProjectDto {
  @IsString()
  @Length(1, 120)
  slug!: string;

  @IsString()
  @Length(1, 200)
  title!: string;

  @IsString()
  @Length(1, 500)
  summary!: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsString()
  @Length(1, 80)
  boardModel!: string;

  @IsString()
  @Length(1, 60)
  mcu!: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  specs?: Record<string, string>;

  @IsOptional()
  @IsArray()
  gallery?: string[];

  @IsOptional()
  @IsUrl({ require_tld: false })
  externalUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  sourceZipUrl?: string;

  @IsOptional()
  @IsArray()
  kbTags?: string[];

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  summary?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  specs?: Record<string, string>;

  @IsOptional()
  @IsArray()
  gallery?: string[];

  @IsOptional()
  @IsUrl({ require_tld: false })
  externalUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  sourceZipUrl?: string;

  @IsOptional()
  @IsArray()
  kbTags?: string[];

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsString()
  status?: 'draft' | 'published' | 'archived';
}

@Controller('admin/projects')
@Roles('admin')
export class AdminProjectsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.prisma.showcaseProject.findMany({
      where: status ? { status: status as never } : {},
      orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }],
    });
  }

  @Post()
  create(@Body() dto: CreateProjectDto) {
    return this.prisma.showcaseProject.create({
      data: {
        slug: dto.slug,
        title: dto.title,
        summary: dto.summary,
        body: dto.body ?? null,
        coverUrl: dto.coverUrl ?? null,
        boardModel: dto.boardModel,
        mcu: dto.mcu,
        tags: dto.tags ?? [],
        specs: dto.specs ?? {},
        gallery: dto.gallery ?? [],
        externalUrl: dto.externalUrl ?? null,
        sourceZipUrl: dto.sourceZipUrl ?? null,
        kbTags: dto.kbTags ?? [],
        featured: dto.featured ?? false,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  @Patch(':slug')
  update(@Param('slug') slug: string, @Body() dto: UpdateProjectDto) {
    return this.prisma.showcaseProject.update({
      where: { slug },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.coverUrl !== undefined ? { coverUrl: dto.coverUrl } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        ...(dto.specs !== undefined ? { specs: dto.specs } : {}),
        ...(dto.gallery !== undefined ? { gallery: dto.gallery } : {}),
        ...(dto.externalUrl !== undefined ? { externalUrl: dto.externalUrl } : {}),
        ...(dto.sourceZipUrl !== undefined ? { sourceZipUrl: dto.sourceZipUrl } : {}),
        ...(dto.kbTags !== undefined ? { kbTags: dto.kbTags } : {}),
        ...(dto.featured !== undefined ? { featured: dto.featured } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status as never } : {}),
      },
    });
  }

  @Delete(':slug')
  async remove(@Param('slug') slug: string) {
    await this.prisma.showcaseProject.delete({ where: { slug } });
    return { ok: true };
  }
}

export { Public };
