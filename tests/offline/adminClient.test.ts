import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeAdminClient } from '../helpers/clients.ts';
import { bunNetworkError, fakeServer } from '../helpers/fake-server.ts';

const KEY_ID = 'ca7d5694-96eb-4263-a9a4-7f7e4211529e:20c2abcf-4c3c-4cd6-8ae8-8bd2a7d4da38';
const DEVELOPER_KEY_JSON = {
  key_id: KEY_ID,
  label: 'developer key prod',
  creation_time: '2025-07-08T08:15:29.362Z',
  deactivated_time: null,
  is_deactivated: false,
  usage_limits: {
    characters: 5000,
    speech_to_text_milliseconds: null,
    speech_to_speech_milliseconds: 60000,
  },
};

describe('DeepLAdminClient constructor', () => {
  it.each([[''], ['  \n']])('requires an admin key, rejecting %p', (key) => {
    expect(() => new deepl.DeepLAdminClient(key)).toThrow(deepl.ArgumentError);
  });

  it('trims the admin key and sends it in the Authorization header', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').reply(200, []);

    await makeAdminClient(server, { adminKey: ' k:adm\n' }).listDeveloperKeys();

    expect(server.requests[0]?.headers.get('authorization')).toBe('DeepL-Auth-Key k:adm');
  });

  it('throws ArgumentError for an invalid serverUrl', () => {
    expect(() => makeAdminClient(fakeServer(), { serverUrl: 'api.deepl.com' })).toThrow(
      deepl.ArgumentError,
    );
  });

  it('uses the server URL option, and api.deepl.com by default', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').times(2).reply(200, []);

    await makeAdminClient(server, { serverUrl: 'http://localhost:3000' }).listDeveloperKeys();
    await new deepl.DeepLAdminClient('k:fx', { fetch: server.fetch }).listDeveloperKeys();

    expect(server.requests.map((r) => r.url.origin)).toEqual([
      'http://localhost:3000',
      'https://api.deepl.com',
    ]);
  });
});

describe('DeepLAdminClient analytics', () => {
  it('gets usage analytics', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, {
      usage_report: {
        total_usage: {
          total_characters: 9619,
          text_translation_characters: 4892,
          document_translation_characters: 0,
          text_improvement_characters: 4727,
          speech_to_text_minutes: 107.46,
          speech_to_speech_minutes: 3.5,
        },
        group_by: 'key_and_day',
        start_date: '2025-09-29T00:00:00',
        end_date: '2025-10-01T00:00:00',
        key_and_day_usages: [
          {
            api_key: 'dc88****3a2c',
            api_key_label: 'Staging API Key',
            usage_date: '2025-09-29T00:00:00Z',
            usage: {
              total_characters: 315,
              text_translation_characters: 159,
              document_translation_characters: 0,
              text_improvement_characters: 156,
              speech_to_text_minutes: 11.94,
            },
          },
        ],
      },
    });

    const report = await makeAdminClient(server).getUsageAnalytics(
      new Date(Date.UTC(2025, 8, 29)),
      '2025-10-01',
      'key_and_day',
    );

    expect(server.requests[0]?.url.search).toBe(
      '?start_date=2025-09-29&end_date=2025-10-01&group_by=key_and_day',
    );
    expect(report.totalUsage?.totalCharacters).toBe(9619);
    expect(report.totalUsage?.speechToTextMinutes).toBe(107.46);
    expect(report.totalUsage?.speechToSpeechMinutes).toBe(3.5);
    expect(report.groupBy).toBe('key_and_day');
    expect(report.startDate).toEqual(new Date('2025-09-29T00:00:00Z'));
    expect(report.keyUsages).toEqual([]);
    expect(report.keyAndDayUsages).toEqual([
      {
        apiKey: 'dc88****3a2c',
        apiKeyLabel: 'Staging API Key',
        usageDate: new Date('2025-09-29T00:00:00Z'),
        usage: {
          totalCharacters: 315,
          textTranslationCharacters: 159,
          documentTranslationCharacters: 0,
          textImprovementCharacters: 156,
          speechToTextMinutes: 11.94,
          speechToSpeechMinutes: undefined,
        },
      },
    ]);
  });

  it('sends the UTC date of a Date that is near midnight in another time zone', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, { usage_report: {} });

    await makeAdminClient(server).getUsageAnalytics(
      new Date('2026-10-20T00:30:00+02:00'),
      '2026-10-21',
    );

    expect(server.requests[0]?.url.search).toBe('?start_date=2026-10-19&end_date=2026-10-21');
  });

  it('gets custom tag usage analytics', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics/custom-tags').reply(200, {
      custom_tag_usage_report: {
        aggregate_by: 'day',
        start_date: '2026-05-03T00:00:00',
        end_date: '2026-05-15T00:00:00',
        next_page: 3,
        usage: [
          {
            custom_tag: 'example-custom-tag',
            usage_date: '2026-05-04T00:00:00Z',
            breakdown: {
              total_characters: 380,
              text_translation_characters: 380,
              text_improvement_characters: 0,
              speech_to_text_minutes: 12.5,
              speech_to_speech_minutes: 4.2,
            },
          },
        ],
      },
    });

    const report = await makeAdminClient(server).getCustomTagUsageAnalytics(
      new Date('2026-05-03T12:30:00Z'),
      '2026-05-15',
      'day',
      2,
    );

    expect(server.requests[0]?.url.search).toBe(
      '?start_date=2026-05-03&end_date=2026-05-15&aggregate_by=day&page=2',
    );
    expect(report.aggregateBy).toBe('day');
    expect(report.endDate).toEqual(new Date('2026-05-15T00:00:00Z'));
    expect(report.nextPage).toBe(3);
    expect(report.usage[0]?.customTag).toBe('example-custom-tag');
    expect(report.usage[0]?.breakdown.speechToSpeechMinutes).toBe(4.2);
    expect(report.usage[0]?.usageDate).toEqual(new Date('2026-05-04T00:00:00Z'));
  });

  it('sends group_by and aggregate_by values outside the known set, and a page alone', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, { usage_report: {} });
    server.on('GET', '/v2/admin/analytics/custom-tags').times(2).reply(200, {});
    const client = makeAdminClient(server);

    await client.getUsageAnalytics('2025-09-29', '2025-10-01', 'key_and_week');
    await client.getCustomTagUsageAnalytics('2025-09-29', '2025-10-01', 'week');
    await client.getCustomTagUsageAnalytics('2025-09-29', '2025-10-01', undefined, 3);

    expect(server.requests.map((r) => r.url.search)).toEqual([
      '?start_date=2025-09-29&end_date=2025-10-01&group_by=key_and_week',
      '?start_date=2025-09-29&end_date=2025-10-01&aggregate_by=week',
      '?start_date=2025-09-29&end_date=2025-10-01&page=3',
    ]);
  });

  it('leaves totals, dates and speechToSpeechMinutes undefined when the API omits them', async () => {
    const breakdown = { total_characters: 10, speech_to_text_minutes: 1.5 };
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, {
      usage_report: { group_by: 'key', key_usages: [{ api_key: 'k1', usage: breakdown }] },
    });
    server.on('GET', '/v2/admin/analytics/custom-tags').reply(200, {
      custom_tag_usage_report: { usage: [{ custom_tag: 't', breakdown }] },
    });
    const client = makeAdminClient(server);

    const report = await client.getUsageAnalytics('2025-09-29', '2025-10-01', 'key');
    const tags = await client.getCustomTagUsageAnalytics('2025-09-29', '2025-10-01');

    expect([report.totalUsage, report.startDate, report.endDate]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(report.keyUsages[0]?.usage.speechToSpeechMinutes).toBeUndefined();
    expect([tags.startDate, tags.endDate]).toEqual([undefined, undefined]);
    expect(tags.usage[0]?.breakdown.totalCharacters).toBe(10);
    expect(tags.usage[0]?.breakdown.speechToSpeechMinutes).toBeUndefined();
  });

  it('parses malformed analytics responses tolerantly', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, {
      usage_report: {
        total_usage: { total_characters: 'x', text_translation_characters: 5 },
        start_date: 7,
        group_by: 'keyAndDay',
        key_and_day_usages: ['x', { api_key: 'k', api_key_label: 1, usage_date: 'bad' }],
      },
    });
    server.on('GET', '/v2/admin/analytics/custom-tags').reply(200, {
      custom_tag_usage_report: {
        aggregate_by: 'day',
        next_page: null,
        usage: ['x', { custom_tag: 't', breakdown: 'bad' }],
      },
    });
    const client = makeAdminClient(server);

    const report = await client.getUsageAnalytics('2025-09-29', '2025-10-01');
    const tags = await client.getCustomTagUsageAnalytics('2025-09-29', '2025-10-01');

    expect(report.totalUsage?.totalCharacters).toBe(0);
    expect(report.totalUsage?.textTranslationCharacters).toBe(5);
    expect(report.startDate).toBeUndefined();
    expect(report.groupBy).toBe('keyAndDay');
    expect(report.keyAndDayUsages).toHaveLength(1);
    expect(report.keyAndDayUsages[0]).toMatchObject({ apiKey: 'k' });
    expect(report.keyAndDayUsages[0]?.apiKeyLabel).toBeUndefined();
    expect(report.keyAndDayUsages[0]?.usageDate).toBeUndefined();
    expect(tags.nextPage).toBeUndefined();
    expect(tags.usage).toHaveLength(1);
    expect(tags.usage[0]?.breakdown.totalCharacters).toBe(0);
  });

  it('throws a DeepLError if an analytics response is not a JSON object', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/analytics').reply(200, '[]');
    server.on('GET', '/v2/admin/analytics/custom-tags').reply(200, '"x"');
    const client = makeAdminClient(server);

    await expect(client.getUsageAnalytics('2025-01-01', '2025-02-01')).rejects.toThrow(
      'not a JSON object',
    );
    await expect(client.getCustomTagUsageAnalytics('2025-01-01', '2025-02-01')).rejects.toThrow(
      'not a JSON object',
    );
  });

  it.each<[Date | string, Date | string]>([
    ['2025-9-29', '2025-10-01'],
    ['2025-02-30', '2025-10-01'],
    ['29.09.2025', '2025-10-01'],
    [new Date(Number.NaN), '2025-10-01'],
  ])('rejects the date range %p - %p without a request', async (start, end) => {
    const server = fakeServer();
    const client = makeAdminClient(server);

    await expect(client.getUsageAnalytics(start, end)).rejects.toThrow(deepl.ArgumentError);
    await expect(client.getCustomTagUsageAnalytics(start, end)).rejects.toThrow(
      deepl.ArgumentError,
    );
    expect(server.requests).toHaveLength(0);
  });
});

describe('DeepLAdminClient developer keys', () => {
  it('creates a developer key', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/admin/developer-keys').reply(200, DEVELOPER_KEY_JSON);

    const key = await makeAdminClient(server).createDeveloperKey({ label: 'developer key prod' });

    expect(server.requests[0]?.json()).toEqual({ label: 'developer key prod' });
    expect(key).toEqual({
      keyId: KEY_ID,
      label: 'developer key prod',
      creationTime: new Date('2025-07-08T08:15:29.362Z'),
      deactivatedTime: undefined,
      isDeactivated: false,
      usageLimits: {
        characters: 5000,
        speechToTextMilliseconds: null,
        speechToSpeechMilliseconds: 60000,
      },
    });
  });

  it('sends an empty body to create a developer key without options', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/admin/developer-keys').reply(200, DEVELOPER_KEY_JSON);

    await makeAdminClient(server).createDeveloperKey();

    expect(server.requests[0]?.json()).toEqual({});
  });

  it('lists developer keys', async () => {
    const deactivated = {
      ...DEVELOPER_KEY_JSON,
      is_deactivated: true,
      deactivated_time: '2025-07-09T08:15:29.362Z',
    };
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').reply(200, [DEVELOPER_KEY_JSON, deactivated]);

    const keys = await makeAdminClient(server).listDeveloperKeys();

    expect(keys.map((k) => k.isDeactivated)).toEqual([false, true]);
    expect(keys[1]?.deactivatedTime).toEqual(new Date('2025-07-09T08:15:29.362Z'));
  });

  it('modifies developer keys by ID or DeveloperKey', async () => {
    const server = fakeServer();
    server.on('PUT', '/v2/admin/developer-keys/deactivate').reply(200, DEVELOPER_KEY_JSON);
    server.on('PUT', '/v2/admin/developer-keys/label').reply(200, DEVELOPER_KEY_JSON);
    server.on('PUT', '/v2/admin/developer-keys/limits').times(2).reply(200, DEVELOPER_KEY_JSON);
    const client = makeAdminClient(server);

    const developerKey = await client.deactivateDeveloperKey(KEY_ID);
    await client.renameDeveloperKey(developerKey, 'renamed');
    await client.setDeveloperKeyUsageLimits(developerKey, {
      characters: 0,
      speechToTextMilliseconds: null,
    });
    const key = await client.setDeveloperKeyUsageLimits(KEY_ID, {
      speechToSpeechMilliseconds: 60000,
    });

    expect(server.requests.map((r) => r.json())).toEqual([
      { key_id: KEY_ID },
      { key_id: KEY_ID, label: 'renamed' },
      { key_id: KEY_ID, characters: 0, speech_to_text_milliseconds: null },
      { key_id: KEY_ID, speech_to_speech_milliseconds: 60000 },
    ]);
    expect(key.usageLimits?.speechToSpeechMilliseconds).toBe(60000);
  });

  it('adds extraBodyParameters last to the developer key request bodies', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/admin/developer-keys').reply(200, DEVELOPER_KEY_JSON);
    server.on('PUT', '/v2/admin/developer-keys/deactivate').reply(200, DEVELOPER_KEY_JSON);
    server.on('PUT', '/v2/admin/developer-keys/label').reply(200, DEVELOPER_KEY_JSON);
    server.on('PUT', '/v2/admin/developer-keys/limits').reply(200, DEVELOPER_KEY_JSON);
    const client = makeAdminClient(server);

    await client.createDeveloperKey({
      label: 'mine',
      extraBodyParameters: { label: 'override', beta: true },
    });
    await client.deactivateDeveloperKey(KEY_ID, { extraBodyParameters: { beta: 'x' } });
    await client.renameDeveloperKey(KEY_ID, 'renamed', { extraBodyParameters: { n: 1 } });
    await client.setDeveloperKeyUsageLimits(
      KEY_ID,
      { characters: 0 },
      { extraBodyParameters: { key_id: 'other' } },
    );

    expect(server.requests.map((r) => r.json())).toEqual([
      { label: 'override', beta: true },
      { key_id: KEY_ID, beta: 'x' },
      { key_id: KEY_ID, label: 'renamed', n: 1 },
      { key_id: 'other', characters: 0 },
    ]);
  });

  it.each<[string, (client: deepl.DeepLAdminClient) => Promise<unknown>]>([
    ['deactivate with an empty key ID', (c) => c.deactivateDeveloperKey('')],
    ['rename a key without ID', (c) => c.renameDeveloperKey({} as deepl.DeveloperKey, 'n')],
    ['set limits of a null key', (c) => c.setDeveloperKeyUsageLimits(null as never, {})],
  ])('throws ArgumentError to %s', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeAdminClient(server))).rejects.toThrow(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('parses malformed developer key lists tolerantly', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').reply(200, [
      { ...DEVELOPER_KEY_JSON, creation_time: 'bad' },
      'x',
      { label: 'no id' },
      {
        ...DEVELOPER_KEY_JSON,
        usage_limits: { characters: 'many', speech_to_text_milliseconds: Number.MAX_VALUE },
      },
      { key_id: KEY_ID, creation_time: '2025-07-08T08:15:29' },
      { ...DEVELOPER_KEY_JSON, label: '', is_deactivated: 'true' },
    ]);

    const keys = await makeAdminClient(server).listDeveloperKeys();

    expect(keys).toHaveLength(4);
    expect(keys[0]?.creationTime).toBeUndefined();
    expect(keys[0]?.usageLimits?.speechToSpeechMilliseconds).toBe(60000);
    expect(keys[1]?.usageLimits?.characters).toBeNull();
    // A timestamp without a time zone is UTC.
    expect(keys[2]?.creationTime).toEqual(new Date('2025-07-08T08:15:29Z'));
    expect([keys[2]?.label, keys[2]?.usageLimits]).toEqual([undefined, undefined]);
    // Only JSON true is deactivated.
    expect([keys[3]?.label, keys[3]?.isDeactivated]).toEqual(['', false]);
  });

  it.each([
    ['null', null],
    ['no key_id', { label: 'no id' }],
    ['an empty key_id', { ...DEVELOPER_KEY_JSON, key_id: '' }],
    ['a numeric key_id', { ...DEVELOPER_KEY_JSON, key_id: 7 }],
    ['an array', [DEVELOPER_KEY_JSON]],
  ])('throws a DeepLError for a developer key response with %s', async (_, body) => {
    const server = fakeServer();
    server.on('POST', '/v2/admin/developer-keys').reply(200, JSON.stringify(body));

    await expect(makeAdminClient(server).createDeveloperKey()).rejects.toThrow(deepl.DeepLError);
  });

  it('throws a DeepLError if the developer key list is not an array', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').reply(200, { keys: [] });

    await expect(makeAdminClient(server).listDeveloperKeys()).rejects.toThrow(
      'Developer keys response is not a list',
    );
  });

  it('throws AuthorizationError on 403', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').reply(403, { message: 'Forbidden' });

    await expect(makeAdminClient(server).listDeveloperKeys()).rejects.toBeInstanceOf(
      deepl.AuthorizationError,
    );
  });
});

describe('DeepLAdminClient developer key creation retries', () => {
  it.each<[string, (server: ReturnType<typeof fakeServer>) => void, boolean, number]>([
    [
      'a 500 response',
      (s) => s.on('POST', '/v2/admin/developer-keys').times(6).reply(500),
      false,
      1,
    ],
    [
      'a connection reset',
      (s) =>
        s.on('POST', '/v2/admin/developer-keys').times(6).throws(bunNetworkError('ECONNRESET')),
      false,
      1,
    ],
    [
      'a 429 response',
      (s) => s.on('POST', '/v2/admin/developer-keys').times(6).reply(429),
      true,
      6,
    ],
    [
      'a refused connection',
      (s) =>
        s.on('POST', '/v2/admin/developer-keys').times(6).throws(bunNetworkError('ECONNREFUSED')),
      true,
      6,
    ],
  ])('after %s reports shouldRetry %s', async (_, failing, shouldRetry, attempts) => {
    const server = fakeServer();
    failing(server);

    const error = await makeAdminClient(server)
      .createDeveloperKey()
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DeepLError);
    expect(error.shouldRetry).toBe(shouldRetry);
    expect(server.requests).toHaveLength(attempts);
  });

  it('retries rate-limited developer key creation', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/admin/developer-keys').reply(429);
    server.on('POST', '/v2/admin/developer-keys').reply(200, DEVELOPER_KEY_JSON);

    const key = await makeAdminClient(server).createDeveloperKey();

    expect(key.keyId).toBe(KEY_ID);
  });
});
