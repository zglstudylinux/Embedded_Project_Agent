import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * 信封加密（Envelope Encryption）
 *
 * - 主密钥（MASTER_KEY）只在进程内存中，用于包裹每行数据的 DEK
 * - 每行数据一个独立 DEK（32 bytes），用 AES-256-GCM 加密实际密钥
 * - 即使数据库泄露，没有主密钥也无法解密；轮换主密钥时只需重包 DEK
 */
@Injectable()
export class CryptoService {
  private readonly masterKey: Buffer;

  constructor() {
    const raw = process.env.MASTER_KEY;
    if (!raw) {
      throw new Error('缺少 MASTER_KEY 环境变量（base64 编码的 32 字节密钥）');
    }
    this.masterKey = Buffer.from(raw, 'base64');
    if (this.masterKey.length !== 32) {
      throw new Error('MASTER_KEY 必须是 base64 编码的 32 字节密钥');
    }
  }

  /**
   * 使用 HKDF 从主密钥派生子密钥（避免直接复用主密钥），
   * purpose 区分不同用途，实现密钥隔离。
   */
  private deriveKey(purpose: string, salt: Buffer): Buffer {
    const derived = hkdfSync('sha256', this.masterKey, salt, Buffer.from(purpose), 32);
    return Buffer.from(derived);
  }

  /** 加密明文，返回密文组件 */
  encrypt(plaintext: string): {
    ciphertext: string;
    iv: string;
    authTag: string;
    wrappedDek: string;
  } {
    const dek = randomBytes(32);
    const iv = randomBytes(12);

    const cipher = createCipheriv('aes-256-gcm', dek, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // 用主密钥派生的 KEK 包裹 DEK
    const kekSalt = randomBytes(16);
    const kek = this.deriveKey('dek-wrap', kekSalt);
    const wrapIv = randomBytes(12);
    const wrapCipher = createCipheriv('aes-256-gcm', kek, wrapIv);
    const wrapped = Buffer.concat([wrapCipher.update(dek), wrapCipher.final()]);
    const wrapTag = wrapCipher.getAuthTag();

    // wrappedDek 打包格式：salt(16) | iv(12) | tag(16) | ciphertext(32)
    const wrappedDek = Buffer.concat([kekSalt, wrapIv, wrapTag, wrapped]).toString('base64');

    return {
      ciphertext: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      wrappedDek,
    };
  }

  /** 解密，失败抛出异常（不泄露具体原因） */
  decrypt(payload: {
    ciphertext: string;
    iv: string;
    authTag: string;
    wrappedDek: string;
  }): string {
    const wrappedBuf = Buffer.from(payload.wrappedDek, 'base64');
    if (wrappedBuf.length < 44) {
      throw new Error('凭证数据损坏');
    }

    const kekSalt = wrappedBuf.subarray(0, 16);
    const wrapIv = wrappedBuf.subarray(16, 28);
    const wrapTag = wrappedBuf.subarray(28, 44);
    const wrappedDek = wrappedBuf.subarray(44);

    const kek = this.deriveKey('dek-wrap', kekSalt);
    const unwrapCipher = createDecipheriv('aes-256-gcm', kek, wrapIv);
    unwrapCipher.setAuthTag(wrapTag);
    const dek = Buffer.concat([unwrapCipher.update(wrappedDek), unwrapCipher.final()]);

    const decipher = createDecipheriv(
      'aes-256-gcm',
      dek,
      Buffer.from(payload.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  /** 生成用于展示的 key 提示：sk-abc...wxyz */
  buildKeyHint(apiKey: string): string {
    if (apiKey.length <= 8) return '****';
    return `${apiKey.slice(0, 4)}****${apiKey.slice(-4)}`;
  }
}
