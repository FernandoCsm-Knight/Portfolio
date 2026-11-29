import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import test from 'node:test';
import { emitirTokenSessao, lerTokenSessao } from '../api/_game.js';
import gameStart from '../api/game-start.js';
import score from '../api/score.js';
import { DURACAO_S, pontuar } from '../shared/gameScoring.js';

const SEGREDO = 'segredo-de-teste';

const ENV = {
  GAME_SECRET: SEGREDO,
  RECAPTCHA_PROJECT_ID: 'projeto',
  RECAPTCHA_API_KEY: 'chave',
  VITE_RECAPTCHA_SITE_KEY: 'site',
  VITE_SUPABASE_URL: 'https://exemplo.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_teste',
};

function resposta() {
  return {
    statusCode: 0,
    headers: {},
    setHeader(nome, valor) { this.headers[nome] = valor; },
    status(codigo) { this.statusCode = codigo; return this; },
    json(corpo) { this.body = corpo; return this; },
  };
}

async function chamar(handler, body, method = 'POST') {
  const response = resposta();
  await handler({ method, body }, response);
  return response;
}

/** Ambiente com reCAPTCHA aprovando e o PostgREST respondendo `insercao()`. */
async function comAmbiente(insercao, corpoTeste) {
  const anteriores = Object.fromEntries(Object.keys(ENV).map((k) => [k, process.env[k]]));
  const fetchAnterior = globalThis.fetch;
  const logAnterior = console.log;
  Object.assign(process.env, ENV);
  console.log = () => {};
  const inseridas = [];
  globalThis.fetch = async (url, options = {}) => {
    const endereco = String(url);
    if (endereco.includes('recaptchaenterprise')) {
      return new Response(JSON.stringify({
        tokenProperties: { valid: true, action: 'score' },
        riskAnalysis: { score: 0.9 },
      }), { status: 200 });
    }
    if (endereco.includes('/rest/v1/game_scores')) {
      inseridas.push(JSON.parse(options.body));
      return insercao();
    }
    throw new Error(`fetch inesperado: ${endereco}`);
  };
  try {
    await corpoTeste(inseridas);
  } finally {
    globalThis.fetch = fetchAnterior;
    console.log = logAnterior;
    for (const [k, v] of Object.entries(anteriores)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const criado = () => new Response(null, { status: 201 });
const tokenAntigo = () => emitirTokenSessao(SEGREDO, Date.now() - (DURACAO_S + 3) * 1000);

test('token de sessão sobrevive à ida e volta e recusa adulteração', () => {
  const token = emitirTokenSessao(SEGREDO, 1000);
  const sessao = lerTokenSessao(token, SEGREDO);
  assert.equal(sessao.inicio, 1000);
  assert.match(sessao.id, /^[0-9a-f-]{36}$/);

  assert.equal(lerTokenSessao(token, 'outro-segredo'), null);
  const [payload, assinatura] = token.split('.');
  const forjado = Buffer.from(JSON.stringify({ id: sessao.id, inicio: 0 })).toString('base64url');
  assert.equal(lerTokenSessao(`${forjado}.${assinatura}`, SEGREDO), null);
  assert.equal(lerTokenSessao(payload, SEGREDO), null);
  assert.equal(lerTokenSessao(null, SEGREDO), null);
});

test('game-start emite token e falha fechado sem segredo', async () => {
  const anterior = process.env.GAME_SECRET;
  const erroAnterior = console.error;
  console.error = () => {};
  try {
    process.env.GAME_SECRET = SEGREDO;
    const ok = await chamar(gameStart);
    assert.equal(ok.statusCode, 200);
    assert.ok(lerTokenSessao(ok.body.sessionToken, SEGREDO));
    assert.equal((await chamar(gameStart, undefined, 'GET')).statusCode, 405);

    delete process.env.GAME_SECRET;
    assert.equal((await chamar(gameStart)).statusCode, 503);
  } finally {
    console.error = erroAnterior;
    if (anterior === undefined) delete process.env.GAME_SECRET;
    else process.env.GAME_SECRET = anterior;
  }
});

test('score recalcula a pontuação no servidor e ignora a do cliente', async () => {
  await comAmbiente(criado, async (inseridas) => {
    const hits = [1, 2, 3, 40, 80];
    const res = await chamar(score, {
      token: 'recaptcha', sessionToken: tokenAntigo(), name: '  Mergulhador ', hits, shots: 9, score: 999999,
    });
    assert.equal(res.statusCode, 201);
    assert.equal(inseridas.length, 1);
    const { pontos, maiorCombo } = pontuar(hits);
    assert.equal(inseridas[0].score, pontos);
    assert.equal(inseridas[0].max_combo, maiorCombo);
    assert.equal(inseridas[0].hits, 5);
    assert.equal(inseridas[0].name, 'Mergulhador');
    assert.equal(inseridas[0].moderation_status, undefined);
  });
});

test('score recusa sessão inválida, partida curta demais e dados implausíveis', async () => {
  await comAmbiente(criado, async (inseridas) => {
    const base = { token: 'recaptcha', name: 'Ana', hits: [1, 2], shots: 2 };
    const forjado = emitirTokenSessao('outro', Date.now() - 100000);
    assert.equal((await chamar(score, { ...base, sessionToken: forjado })).statusCode, 400);

    const recente = emitirTokenSessao(SEGREDO, Date.now() - 10000);
    assert.equal((await chamar(score, { ...base, sessionToken: recente })).statusCode, 400);

    const antigo = emitirTokenSessao(SEGREDO, Date.now() - 60 * 60 * 1000);
    assert.equal((await chamar(score, { ...base, sessionToken: antigo })).statusCode, 400);

    const rapido = { ...base, sessionToken: tokenAntigo(), hits: [1, 1.01] };
    assert.equal((await chamar(score, rapido)).statusCode, 400);

    const semDisparos = { ...base, sessionToken: tokenAntigo(), shots: 1 };
    assert.equal((await chamar(score, semDisparos)).statusCode, 400);

    const semNome = { ...base, sessionToken: tokenAntigo(), name: ' ' };
    assert.equal((await chamar(score, semNome)).statusCode, 400);

    assert.equal(inseridas.length, 0);
  });
});

test('score soma esbarrões na pontuação, sem exigir disparos para eles', async () => {
  await comAmbiente(criado, async (inseridas) => {
    const hits = [1, 40];
    const bumps = [2, 3, 50];
    const res = await chamar(score, {
      token: 'recaptcha', sessionToken: tokenAntigo(), name: 'Ana', hits, bumps, shots: 2,
    });
    assert.equal(res.statusCode, 201);
    assert.equal(inseridas[0].score, pontuar(hits, bumps).pontos);
    assert.equal(inseridas[0].bumps, 3);
    assert.equal(inseridas[0].hits, 2);
  });
});

test('score recusa esbarrões implausíveis e aceita cliente sem o campo', async () => {
  await comAmbiente(criado, async (inseridas) => {
    const base = { token: 'recaptcha', name: 'Ana', hits: [1], shots: 1 };
    const foraDeOrdem = { ...base, sessionToken: tokenAntigo(), bumps: [2, 1.5] };
    assert.equal((await chamar(score, foraDeOrdem)).statusCode, 400);
    const foraDaPartida = { ...base, sessionToken: tokenAntigo(), bumps: [DURACAO_S + 5] };
    assert.equal((await chamar(score, foraDaPartida)).statusCode, 400);
    assert.equal(inseridas.length, 0);

    const semCampo = await chamar(score, { ...base, sessionToken: tokenAntigo() });
    assert.equal(semCampo.statusCode, 201);
    assert.equal(inseridas[0].bumps, 0);
  });
});

test('score devolve 409 quando a partida já foi enviada', async () => {
  const duplicada = () => new Response(
    JSON.stringify({ code: '23505', message: 'duplicate key value' }),
    { status: 409, headers: { 'content-type': 'application/json' } },
  );
  await comAmbiente(duplicada, async () => {
    const res = await chamar(score, {
      token: 'recaptcha', sessionToken: tokenAntigo(), name: 'Ana', hits: [5], shots: 1,
    });
    assert.equal(res.statusCode, 409);
  });
});
