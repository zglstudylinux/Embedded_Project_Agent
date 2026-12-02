import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from './crypto.service';
import type { CreateCredentialDto, Provider, UpdateCredentialDto } from './credentials.dto';

/** 厂商标识 → 默认 base_url + 能力矩阵 */
export const PROVIDER_SPECS: Record<
  Provider,
  { name: string; baseUrl: string; capabilities: string[] }
> = {
  deepseek: {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    capabilities: ['tools', 'reasoning'],
  },
  zhipu: {
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    capabilities: ['tools', 'vision', 'reasoning'],
  },
  moonshot: {
    name: 'Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    capabilities: ['tools'],
  },
  qwen: {
    name: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    capabilities: ['tools', 'vision'],
  },
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    capabilities: ['tools', 'vision', 'reasoning'],
  },
  custom: {
    name: '自定义',
    baseUrl: '',
    capabilities: ['tools'],
  },
};

@Injectable()
export class CredentialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  /** 列表：永不返回明文或密文，只给展示用信息 */
  async list(userId: string) {
    const rows = await this.prisma.llmCredential.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      providerName: PROVIDER_SPECS[row.provider as Provider]?.name ?? row.provider,
      label: row.label,
      keyHint: row.keyHint,
      baseUrl: row.baseUrl,
      capabilities: row.capabilities,
      isDefault: row.isDefault,
      lastUsedAt: row.lastUsedAt,
      createdAt: row.createdAt,
    }));
  }

  async create(userId: string, dto: CreateCredentialDto) {
    if (dto.provider === 'custom' && !dto.baseUrl) {
      throw new BadRequestException('自定义厂商必须填写 baseUrl');
    }

    const spec = PROVIDER_SPECS[dto.provider];
    const encrypted = this.crypto.encrypt(dto.apiKey);

    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.llmCredential.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await tx.llmCredential.create({
        data: {
          userId,
          provider: dto.provider,
          label: dto.label,
          baseUrl: dto.baseUrl ?? spec.baseUrl,
          capabilities: spec.capabilities,
          isDefault: dto.isDefault ?? false,
          keyHint: this.crypto.buildKeyHint(dto.apiKey),
          ...encrypted,
        },
      });

      return { id: created.id, keyHint: created.keyHint };
    });
  }

  async update(userId: string, id: string, dto: UpdateCredentialDto) {
    const existing = await this.prisma.llmCredential.findFirst({
      where: { id, userId },
    });
    if (!existing) throw new NotFoundException('凭证不存在');

    const data: Record<string, unknown> = {};
    if (dto.label !== undefined) data.label = dto.label;
    if (dto.baseUrl !== undefined) data.baseUrl = dto.baseUrl;

    if (dto.apiKey) {
      const encrypted = this.crypto.encrypt(dto.apiKey);
      Object.assign(data, encrypted, {
        keyHint: this.crypto.buildKeyHint(dto.apiKey),
        keyVersion: { increment: 1 },
      });
    }

    if (dto.isDefault) {
      await this.prisma.llmCredential.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      data.isDefault = true;
    }

    await this.prisma.llmCredential.update({ where: { id }, data });
    return { ok: true };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.llmCredential.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('凭证不存在');
    await this.prisma.llmCredential.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * 内部接口：解封用户指定（或默认）凭证。
   * 仅由 Agent 服务经共享密钥调用，结果不落库、不写日志。
   */
  async resolve(userId: string, credentialId?: string) {
    const row = await this.prisma.withRetry(() =>
      credentialId
        ? this.prisma.llmCredential.findFirst({ where: { id: credentialId, userId } })
        : this.prisma.llmCredential.findFirst({
            where: { userId },
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          }),
    );

    if (!row) throw new NotFoundException('用户未配置模型凭证');

    const apiKey = this.crypto.decrypt({
      ciphertext: row.ciphertext,
      iv: row.iv,
      authTag: row.authTag,
      wrappedDek: row.wrappedDek,
    });

    await this.prisma.llmCredential.update({
      where: { id: row.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      id: row.id,
      provider: row.provider,
      baseUrl: row.baseUrl,
      capabilities: row.capabilities,
      apiKey,
    };
  }
}
