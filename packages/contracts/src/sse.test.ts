import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

describe('Contract smoke', () => {
  it('SSE 事件 schema 可解析合法事件', async () => {
    const { parseAgentEvent } = await import('@ep/contracts');
    const event = parseAgentEvent(JSON.stringify({ type: 'message.delta', delta: 'hi' }));
    expect(event).toEqual({ type: 'message.delta', delta: 'hi' });
  });

  it('非法事件返回 null 而非抛错', async () => {
    const { parseAgentEvent } = await import('@ep/contracts');
    expect(parseAgentEvent('{bad json')).toBeNull();
    expect(parseAgentEvent(JSON.stringify({ type: 'unknown' }))).toBeNull();
  });
});
