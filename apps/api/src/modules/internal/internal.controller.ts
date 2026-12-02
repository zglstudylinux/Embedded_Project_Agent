import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
} from '@nestjs/common';
import { CredentialsService } from '../credentials/credentials.service';
import { RetrievalService } from '../knowledge/retrieval.service';
import { Public } from '../auth/auth.guard';

/**
 * 服务间内部接口。
 * 只允许持有内部共享密钥的调用方（Agent 服务）访问，
 * 不经过 JwtAuthGuard 的用户鉴权。
 */
@Controller('internal')
export class InternalController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly retrieval: RetrievalService,
  ) {}

  @Public()
  @Post('credentials/resolve')
  async resolve(
    @Headers('x-internal-key') internalKey: string | undefined,
    @Body() body: { userId: string; credentialId?: string },
  ) {
    this.assertInternal(internalKey);
    if (!body?.userId) throw new BadRequestException('缺少 userId');

    return this.credentials.resolve(body.userId, body.credentialId);
  }

  /** Agent 检索知识库 */
  @Public()
  @Post('knowledge/search')
  async search(
    @Headers('x-internal-key') internalKey: string | undefined,
    @Body()
    body: {
      query: string;
      knowledgeBaseIds?: string[];
      topK?: number;
    },
  ) {
    this.assertInternal(internalKey);
    if (!body?.query) throw new BadRequestException('缺少 query');

    return this.retrieval.search({
      query: body.query,
      knowledgeBaseIds: body.knowledgeBaseIds,
      topK: body.topK,
    });
  }

  private assertInternal(key: string | undefined): void {
    const expected = process.env.INTERNAL_API_KEY;
    if (!expected || key !== expected) {
      throw new BadRequestException('无效的内部调用');
    }
  }
}
