import {
  DURACAO_S,
  INTERVALO_MINIMO_ESBARRAO_S,
  pontuar,
  validarAcertos,
} from '../shared/gameScoring.js';
import { autorizarEnvio, clienteAdmin, texto } from './_lib.js';
import { lerSegredoJogo, lerTokenSessao } from './_game.js';

/* Folga para o relógio: a partida só começa depois da contagem regressiva,
   então em condições normais passam ~93 s entre /api/game-start e o envio. */
const DURACAO_MINIMA_MS = (DURACAO_S - 2) * 1000;
/* Quem deixa a tela de resultado aberta ainda pode enviar, mas não um token
   guardado de ontem. */
const IDADE_MAXIMA_MS = 15 * 60 * 1000;

/**
 * Recebe a pontuação de uma partida do minigame.
 *
 * A pontuação NÃO vem do cliente: ele envia os instantes dos acertos de
 * torpedo e dos esbarrões, e a conta é refeita aqui com as mesmas regras de
 * shared/gameScoring.js. Junto
 * com o token de sessão assinado (tempo mínimo real, uma linha por partida),
 * o reCAPTCHA e a moderação manual, isso torna trapacear trabalhoso — não
 * impossível: num jogo que roda no navegador, nada é.
 */
export default async function handler(request, response) {
  const segredo = lerSegredoJogo();
  if (!segredo) {
    console.error('[api] configuração incompleta: GAME_SECRET');
    response.status(503).json({ error: 'unavailable' });
    return;
  }

  const autorizado = await autorizarEnvio(request, response, 'score');
  if (!autorizado) return;
  const { config, corpo } = autorizado;

  const sessao = lerTokenSessao(corpo.sessionToken, segredo);
  if (!sessao) {
    response.status(400).json({ error: 'invalid_session' });
    return;
  }

  const idade = Date.now() - sessao.inicio;
  if (idade < DURACAO_MINIMA_MS || idade > IDADE_MAXIMA_MS) {
    response.status(400).json({ error: 'invalid_session' });
    return;
  }

  const acertos = corpo.hits;
  /* Esbarrões chegaram depois dos torpedos: um cliente de antes deles não
     manda o campo, e isso vale como lista vazia. */
  const esbarroes = corpo.bumps ?? [];
  const disparos = Number(corpo.shots);
  /* Cada lista é conferida por si. A precisão (disparos ≥ acertos) só vale
     para torpedos: esbarrar não gasta disparo. */
  if (!validarAcertos(acertos) || !validarAcertos(esbarroes, INTERVALO_MINIMO_ESBARRAO_S)
      || !Number.isInteger(disparos) || disparos < acertos.length || disparos > 10000) {
    response.status(400).json({ error: 'implausible' });
    return;
  }

  const nome = texto(corpo.name, 16);
  if (nome.length < 2) {
    response.status(400).json({ error: 'invalid_fields' });
    return;
  }

  const { pontos, maiorCombo } = pontuar(acertos, esbarroes);
  const linha = {
    name: nome,
    score: pontos,
    hits: acertos.length,
    bumps: esbarroes.length,
    shots: disparos,
    max_combo: maiorCombo,
    session_id: sessao.id,
  };

  const { error } = await clienteAdmin(config).from('game_scores').insert(linha);
  if (error) {
    if (error.code === '23505') {
      response.status(409).json({ error: 'already_submitted' });
      return;
    }
    console.error('[api] score insert:', error.message);
    response.status(500).json({ error: 'insert_failed' });
    return;
  }

  response.status(201).json({ ok: true, score: pontos });
}
