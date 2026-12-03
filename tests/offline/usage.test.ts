import { describe, expect, it } from 'bun:test';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

describe('DeepLClient.getUsage', () => {
  it('leaves the API Pro fields undefined for a Free response', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, { character_count: 10, character_limit: 100 });

    const usage = await makeDeeplClient(server).getUsage();

    expect(usage.character).toMatchObject({ count: 10, limit: 100 });
    expect([
      usage.apiKeyCharacter,
      usage.speechToTextMinutes,
      usage.speechToSpeechMinutes,
      usage.products,
      usage.startTime,
      usage.endTime,
    ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(usage.toString()).toBe('Usage this billing period:\nCharacters: 10 of 100');
    expect(server.pending()).toEqual([]);
  });
});
