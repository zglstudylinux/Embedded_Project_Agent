import { IsBoolean, IsIn, IsOptional, IsString, IsUrl, Length } from 'class-validator';

export const PROVIDERS = [
  'deepseek',
  'zhipu',
  'moonshot',
  'qwen',
  'openai',
  'custom',
] as const;

export type Provider = (typeof PROVIDERS)[number];

export class CreateCredentialDto {
  @IsIn(PROVIDERS, { message: '不支持的模型厂商' })
  provider!: Provider;

  @IsString()
  @Length(8, 512, { message: 'API Key 长度不合法' })
  apiKey!: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  label?: string;

  /** 自定义厂商必须提供 base_url */
  @IsOptional()
  @IsUrl({ require_tld: false })
  baseUrl?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateCredentialDto {
  @IsOptional()
  @IsString()
  @Length(8, 512)
  apiKey?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  label?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  baseUrl?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
