import { describe, expect, it } from 'bun:test';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';
import { virtualClock } from '../helpers/virtual-clock.ts';

const usage = { character_count: 1, character_limit: 2 };

describe('retry backoff', () => {
  it('waits 1 s before the first retry and 1.6 times longer before each next one', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').times(3).reply(503);
    server.on('GET', '/v2/usage').reply(200, usage);
    const clock = virtualClock(); // random() = 0.5: no jitter

    await makeDeeplClient(server, { clock }).getUsage();

    expect(clock.sleeps).toEqual([1000, 1600, 2560]);
  });

  it.each([
    [0, 1600 * 0.77],
    [1, 1600 * 1.23],
  ])('applies up to 23%% jitter to the backoff (random() = %d)', async (random, second) => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').times(2).reply(503);
    server.on('GET', '/v2/usage').reply(200, usage);
    const clock = virtualClock();
    clock.randomValue = random;

    await makeDeeplClient(server, { clock }).getUsage();

    expect(clock.sleeps[0]).toBe(1000);
    expect(clock.sleeps[1]).toBeCloseTo(second);
  });

  it('caps the backoff at 120 s', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').times(12).reply(503);
    server.on('GET', '/v2/usage').reply(200, usage);
    const clock = virtualClock();

    await makeDeeplClient(server, { clock, maxRetries: 12 }).getUsage();

    expect(clock.sleeps.at(-1)).toBe(120_000);
  });

  it('counts the time an attempt took against the wait before the next one', async () => {
    const server = fakeServer();
    const clock = virtualClock();
    server.on('GET', '/v2/usage').replyWith(async () => {
      await clock.sleep(300); // the attempt takes 300 ms
      return new Response('', { status: 503 });
    });
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, { clock }).getUsage();

    expect(clock.sleeps).toEqual([300, 700]);
  });
});
