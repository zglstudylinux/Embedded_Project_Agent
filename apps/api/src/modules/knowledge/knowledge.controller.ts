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
import { IngestionService } from './ingestion.service';
import { RetrievalService } from './retrieval.service';

@Controller('admin/knowledge')
@Roles('admin')
export class KnowledgeController {
  constructor(
    private readonly knowledge: KnowledgeService,
    private readonly ingestion: IngestionService,
    private readonly retrieval: RetrievalService,
  ) {}

  @Get('bases')
  listBases() {
    return this.knowledge.listBases();
  }

  @Get('documents')
  listDocuments(@Query('kb') kb?: string, @Query('status') status?: string) {
    return this.knowledge.listDocuments({ kbSlug: kb, status });
  }

  @Post('documents')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 200 * 1024 * 1024 } }))
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('kb') kb: string | undefined,
    @Body('kind') kind: string | undefined,
    @Body('tags') tags: string | undefined,
    @Req() req: { user: { sub: string } },
  ) {
    return this.ingestion.ingest({
      file: file as Express.Multer.File,
      kbSlug: kb ?? 'kb-official-hardware',
      kind: kind ?? 'other',
      tags: tags ? tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      uploadedById: req.user.sub,
    });
  }

  @Post('search')
  search(
    @Body('query') query: string,
    @Body('knowledgeBaseIds') knowledgeBaseIds?: string[],
    @Body('topK') topK?: number,
  ) {
    return this.retrieval.search({ query, knowledgeBaseIds, topK });
  }

  @Delete('documents/:id')
  remove(@Param('id') id: string) {
    return this.ingestion.deleteDocument(id);
  }

  @Get('health')
  health() {
    return this.knowledge.health();
  }
}
