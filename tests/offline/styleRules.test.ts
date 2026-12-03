import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { type FakeServer, fakeServer } from '../helpers/fake-server.ts';

type Method = Parameters<FakeServer['on']>[0];
type Call = (client: deepl.DeepLClient) => Promise<unknown>;

const styleRuleReply = {
  style_id: 's-1',
  name: 'my rule',
  creation_time: '2025-01-02T03:04:05Z',
  updated_time: '2025-01-03T03:04:05Z',
  language: 'en',
  version: 2,
};

const instructionReply = { id: 'i-1', label: 'Label', prompt: 'Prompt', source_language: 'de' };

/** Runs the call against a server answering `method path` and returns the request it sent. */
async function sent(method: Method, path: string, call: Call, reply: unknown = styleRuleReply) {
  const server = fakeServer();
  server.on(method, path).reply(200, reply);
  await call(makeDeeplClient(server));
  const request = server.requests[0];
  if (!request) throw new Error('no request sent');
  return request;
}

describe('DeepLClient.getAllStyleRules', () => {
  it('sends no query by default and parses the style rules', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/style_rules').reply(200, { style_rules: [styleRuleReply] });

    const styleRules = await makeDeeplClient(server).getAllStyleRules();

    expect(server.requests[0]?.url.search).toBe('');
    expect(styleRules).toEqual([
      {
        styleId: 's-1',
        name: 'my rule',
        creationTime: new Date('2025-01-02T03:04:05Z'),
        updatedTime: new Date('2025-01-03T03:04:05Z'),
        language: 'en',
        version: 2,
        configuredRules: undefined,
        customInstructions: undefined,
      },
    ]);
  });

  it('sends page, page_size and detailed and returns configured rules as the wire map', async () => {
    const configuredRules = {
      dates_and_times: { calendar_era: 'use_bc_and_ad' },
      some_new_category: { some_rule: 'some_value' },
    };
    const server = fakeServer();
    server.on('GET', '/v3/style_rules').reply(200, {
      style_rules: [
        {
          ...styleRuleReply,
          configured_rules: configuredRules,
          custom_instructions: [instructionReply],
        },
      ],
    });

    const [styleRule] = await makeDeeplClient(server).getAllStyleRules(0, 10, true);

    expect(server.requests[0]?.url.search).toBe('?page=0&page_size=10&detailed=true');
    expect(styleRule?.configuredRules).toEqual(configuredRules);
    expect(styleRule?.customInstructions).toEqual([
      { id: 'i-1', label: 'Label', prompt: 'Prompt', sourceLanguage: 'de' },
    ]);
  });
});

describe('DeepLClient.createStyleRule', () => {
  it('sends the positional configured rules and custom instructions unchanged', async () => {
    const configuredRules = { dates_and_times: { calendar_era: 'use_bc_and_ad' } };
    const customInstructions = [
      { label: 'Label', prompt: 'Prompt', source_language: 'de' },
      { label: 'L2', prompt: 'P2' },
    ];
    const server = fakeServer();
    server.on('POST', '/v3/style_rules').reply(201, styleRuleReply);

    const styleRule = await makeDeeplClient(server).createStyleRule(
      'my rule',
      'en',
      configuredRules,
      customInstructions,
    );

    expect(server.requests[0]?.json()).toEqual({
      name: 'my rule',
      language: 'en',
      configured_rules: configuredRules,
      custom_instructions: customInstructions,
    });
    expect(styleRule.styleId).toBe('s-1');
  });

  it('sends only name and language when the optional arguments are omitted', async () => {
    const request = await sent('POST', '/v3/style_rules', (c) =>
      c.createStyleRule('my rule', 'en'),
    );

    expect(request.json()).toEqual({ name: 'my rule', language: 'en' });
  });

  it('merges extraBodyParameters into the JSON body last', async () => {
    const request = await sent('POST', '/v3/style_rules', (c) =>
      c.createStyleRule('n', 'en', undefined, undefined, {
        extraBodyParameters: { extra: 'x', label: 'replaced' },
      }),
    );

    expect(request.json()).toEqual({ name: 'n', language: 'en', extra: 'x', label: 'replaced' });
  });

  it('rejects an empty custom instruction source_language before any request', async () => {
    const server = fakeServer();

    await expect(
      makeDeeplClient(server).createStyleRule('my rule', 'en', undefined, [
        { label: 'L', prompt: 'P', source_language: '' },
      ]),
    ).rejects.toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });
});

describe('DeepLClient style rule requests', () => {
  it('getStyleRule sends GET for the URL-encoded style rule ID', async () => {
    const request = await sent('GET', '/v3/style_rules/a%2Fb', (c) => c.getStyleRule('a/b'));

    expect(request.method).toBe('GET');
  });

  it('updateStyleRuleName sends the new name and extra parameters with PATCH', async () => {
    const request = await sent('PATCH', '/v3/style_rules/s-1', (c) =>
      c.updateStyleRuleName('s-1', 'n', { extraBodyParameters: { extra: 'x' } }),
    );

    expect(request.json()).toEqual({ name: 'n', extra: 'x' });
  });

  it('deleteStyleRule sends DELETE for the style rule ID', async () => {
    const request = await sent(
      'DELETE',
      '/v3/style_rules/s-1',
      (c) => c.deleteStyleRule('s-1'),
      '',
    );

    expect(request.method).toBe('DELETE');
  });

  it('updateStyleRuleConfiguredRules sends the rules with PUT and parses the result', async () => {
    const rules = { dates_and_times: { calendar_era: 'use_bc_and_ad' } };
    const server = fakeServer();
    server
      .on('PUT', '/v3/style_rules/s-1/configured_rules')
      .reply(200, { ...styleRuleReply, configured_rules: rules });

    const styleRule = await makeDeeplClient(server).updateStyleRuleConfiguredRules('s-1', rules, {
      extraBodyParameters: { extra: 'x' },
    });

    expect(server.requests[0]?.json()).toEqual({ ...rules, extra: 'x' });
    expect(styleRule.configuredRules).toEqual(rules);
  });
});

describe('DeepLClient custom instructions', () => {
  it('createStyleRuleCustomInstruction sends the instruction and parses the result', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_rules/s-1/custom_instructions').reply(201, instructionReply);

    const result = await makeDeeplClient(server).createStyleRuleCustomInstruction(
      's-1',
      'Label',
      'Prompt',
      'de',
    );

    expect(server.requests[0]?.json()).toEqual({
      label: 'Label',
      prompt: 'Prompt',
      source_language: 'de',
    });
    expect(result).toEqual({ id: 'i-1', label: 'Label', prompt: 'Prompt', sourceLanguage: 'de' });
  });

  it.each([[undefined], [null as unknown as string]])(
    'omits source_language when it is %p',
    async (sourceLanguage) => {
      const created = await sent(
        'POST',
        '/v3/style_rules/s-1/custom_instructions',
        (c) => c.createStyleRuleCustomInstruction('s-1', 'Label', 'Prompt', sourceLanguage),
        instructionReply,
      );
      const updated = await sent(
        'PUT',
        '/v3/style_rules/s-1/custom_instructions/i-1',
        (c) => c.updateStyleRuleCustomInstruction('s-1', 'i-1', 'Label', 'Prompt', sourceLanguage),
        instructionReply,
      );

      expect(created.json()).toEqual({ label: 'Label', prompt: 'Prompt' });
      expect(updated.json()).toEqual({ label: 'Label', prompt: 'Prompt' });
    },
  );

  it('getStyleRuleCustomInstruction sends GET for the URL-encoded IDs', async () => {
    const request = await sent(
      'GET',
      '/v3/style_rules/a%2Fb/custom_instructions/i%2F1',
      (c) => c.getStyleRuleCustomInstruction('a/b', 'i/1'),
      instructionReply,
    );

    expect(request.method).toBe('GET');
  });

  it('createStyleRuleCustomInstruction and updateStyleRuleCustomInstruction merge extra parameters last', async () => {
    const options = { extraBodyParameters: { extra: 'x', label: 'replaced' } };
    const created = await sent(
      'POST',
      '/v3/style_rules/s-1/custom_instructions',
      (c) => c.createStyleRuleCustomInstruction('s-1', 'L', 'P', undefined, options),
      instructionReply,
    );
    const updated = await sent(
      'PUT',
      '/v3/style_rules/s-1/custom_instructions/i-1',
      (c) => c.updateStyleRuleCustomInstruction('s-1', 'i-1', 'L', 'P', 'de', options),
      instructionReply,
    );

    expect(created.json()).toEqual({ label: 'replaced', prompt: 'P', extra: 'x' });
    expect(updated.json()).toEqual({
      label: 'replaced',
      prompt: 'P',
      source_language: 'de',
      extra: 'x',
    });
  });

  it('deleteStyleRuleCustomInstruction sends DELETE for the instruction ID', async () => {
    const request = await sent(
      'DELETE',
      '/v3/style_rules/s-1/custom_instructions/i-1',
      (c) => c.deleteStyleRuleCustomInstruction('s-1', 'i-1'),
      '',
    );

    expect(request.method).toBe('DELETE');
  });
});

describe('DeepLClient style rule methods taking objects', () => {
  const styleRule: deepl.StyleRuleInfo = {
    styleId: 'a/b',
    name: 'my rule',
    creationTime: new Date('2025-01-02T03:04:05Z'),
    updatedTime: new Date('2025-01-03T03:04:05Z'),
    language: 'en',
    version: 2,
  };
  const customInstruction: deepl.CustomInstruction = { id: 'i/1', label: 'L', prompt: 'P' };
  const rulePath = '/v3/style_rules/a%2Fb';
  const instructionPath = `${rulePath}/custom_instructions/i%2F1`;

  it.each<[string, Method, string, Call]>([
    ['getStyleRule', 'GET', rulePath, (c) => c.getStyleRule(styleRule)],
    ['updateStyleRuleName', 'PATCH', rulePath, (c) => c.updateStyleRuleName(styleRule, 'n')],
    ['deleteStyleRule', 'DELETE', rulePath, (c) => c.deleteStyleRule(styleRule)],
    [
      'updateStyleRuleConfiguredRules',
      'PUT',
      `${rulePath}/configured_rules`,
      (c) => c.updateStyleRuleConfiguredRules(styleRule, {}),
    ],
    [
      'createStyleRuleCustomInstruction',
      'POST',
      `${rulePath}/custom_instructions`,
      (c) => c.createStyleRuleCustomInstruction(styleRule, 'L', 'P'),
    ],
    [
      'getStyleRuleCustomInstruction',
      'GET',
      instructionPath,
      (c) => c.getStyleRuleCustomInstruction(styleRule, customInstruction),
    ],
    [
      'updateStyleRuleCustomInstruction',
      'PUT',
      instructionPath,
      (c) => c.updateStyleRuleCustomInstruction(styleRule, customInstruction, 'L', 'P'),
    ],
    [
      'deleteStyleRuleCustomInstruction',
      'DELETE',
      instructionPath,
      (c) => c.deleteStyleRuleCustomInstruction(styleRule, customInstruction),
    ],
  ])('%s uses the IDs of the passed objects', async (_, method, path, call) => {
    const server = fakeServer();
    server.on(method, path).reply(200, {});

    await call(makeDeeplClient(server));

    expect(server.pending()).toEqual([]);
  });
});

describe('DeepLClient style rule methods that validate their arguments', () => {
  it.each<[string, Call]>([
    ['createStyleRule without name', (c) => c.createStyleRule('', 'en')],
    ['createStyleRule without language', (c) => c.createStyleRule('n', '')],
    ['getStyleRule', (c) => c.getStyleRule('')],
    ['updateStyleRuleName without ID', (c) => c.updateStyleRuleName('', 'n')],
    ['updateStyleRuleName without name', (c) => c.updateStyleRuleName('s', '')],
    ['deleteStyleRule', (c) => c.deleteStyleRule('')],
    ['updateStyleRuleConfiguredRules', (c) => c.updateStyleRuleConfiguredRules('', {})],
    [
      'createStyleRuleCustomInstruction without ID',
      (c) => c.createStyleRuleCustomInstruction('', 'L', 'P'),
    ],
    [
      'createStyleRuleCustomInstruction without label',
      (c) => c.createStyleRuleCustomInstruction('s', '', 'P'),
    ],
    [
      'createStyleRuleCustomInstruction without prompt',
      (c) => c.createStyleRuleCustomInstruction('s', 'L', ''),
    ],
    [
      'createStyleRuleCustomInstruction with an empty source language',
      (c) => c.createStyleRuleCustomInstruction('s', 'L', 'P', ''),
    ],
    ['getStyleRuleCustomInstruction without ID', (c) => c.getStyleRuleCustomInstruction('', 'i')],
    [
      'getStyleRuleCustomInstruction without instruction ID',
      (c) => c.getStyleRuleCustomInstruction('s', ''),
    ],
    [
      'getStyleRuleCustomInstruction with an instruction without ID',
      (c) =>
        c.getStyleRuleCustomInstruction('s', {
          label: 'L',
          prompt: 'P',
        } as deepl.CustomInstruction),
    ],
    [
      'updateStyleRuleCustomInstruction without ID',
      (c) => c.updateStyleRuleCustomInstruction('', 'i', 'L', 'P'),
    ],
    [
      'updateStyleRuleCustomInstruction without instruction ID',
      (c) => c.updateStyleRuleCustomInstruction('s', '', 'L', 'P'),
    ],
    [
      'updateStyleRuleCustomInstruction without label',
      (c) => c.updateStyleRuleCustomInstruction('s', 'i', '', 'P'),
    ],
    [
      'updateStyleRuleCustomInstruction without prompt',
      (c) => c.updateStyleRuleCustomInstruction('s', 'i', 'L', ''),
    ],
    [
      'updateStyleRuleCustomInstruction with an empty source language',
      (c) => c.updateStyleRuleCustomInstruction('s', 'i', 'L', 'P', ''),
    ],
    [
      'deleteStyleRuleCustomInstruction without ID',
      (c) => c.deleteStyleRuleCustomInstruction('', 'i'),
    ],
    [
      'deleteStyleRuleCustomInstruction without instruction ID',
      (c) => c.deleteStyleRuleCustomInstruction('s', ''),
    ],
  ])('%s throws ArgumentError without a request', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeDeeplClient(server))).rejects.toThrow(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('throws DeepLError for a malformed style rule response', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/style_rules/s-1').reply(200, 'not json');

    await expect(makeDeeplClient(server).getStyleRule('s-1')).rejects.toThrow(
      /Error parsing response JSON/,
    );
  });

  it('throws NotFoundError when a style rule does not exist', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/style_rules/s-1').reply(404, { message: 'm' });

    const error = await makeDeeplClient(server)
      .getStyleRule('s-1')
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.NotFoundError);
    expect(error.httpStatusCode).toBe(404);
  });
});
