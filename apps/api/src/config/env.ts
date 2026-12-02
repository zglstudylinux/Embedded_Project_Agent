export const API_PREFIX = 'api';

/** 环境变量读取 + 校验（缺失关键项时启动即失败，避免运行时踩坑） */
export interface AppEnv {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  redisUrl: string;
  jwtAccessSecret: string;
  jwtAccessTtl: string;
  jwtRefreshTtl: string;
  /** 主密钥：用于包裹每行 DEK，base64(32 bytes) */
  masterKey: string;
  smsProvider: 'console' | 'tencent';
  ragflowBaseUrl: string;
  ragflowApiKey: string;
  /** 服务间共享密钥，用于 Agent 调用内部接口 */
  internalApiKey: string;
  agentJwtSecret: string;
  s3Endpoint: string;
  s3Bucket: string;
  s3AccessKey: string;
  s3SecretKey: string;
}

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`缺少必需的环境变量：${name}。请参考 .env.example 配置。`);
  }
  return value;
}

export function loadEnv(): AppEnv {
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 8000),
    databaseUrl: required('DATABASE_URL'),
    redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
    jwtAccessSecret: required('JWT_ACCESS_SECRET'),
    jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    jwtRefreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
    masterKey: required('MASTER_KEY'),
    smsProvider: (process.env.SMS_PROVIDER as 'console' | 'tencent') ?? 'console',
    ragflowBaseUrl: process.env.RAGFLOW_BASE_URL ?? 'http://127.0.0.1:9380',
    ragflowApiKey: process.env.RAGFLOW_API_KEY ?? '',
    internalApiKey: required('INTERNAL_API_KEY'),
    agentJwtSecret: required('AGENT_JWT_SECRET'),
    s3Endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
    s3Bucket: process.env.S3_BUCKET ?? 'embedded-platform',
    s3AccessKey: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    s3SecretKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
  };
}
