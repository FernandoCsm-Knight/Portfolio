import { emitirTokenSessao, lerSegredoJogo } from './_game.js';

/**
 * Abre uma partida do minigame: devolve um token assinado com o instante de
 * início, que /api/score exige para aceitar a pontuação.
 *
 * Sem reCAPTCHA aqui de propósito: a chamada acontece durante a contagem
 * regressiva e não grava nada. O reCAPTCHA fica no envio da pontuação, que é
 * onde algo entra no banco.
 */
export default function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const segredo = lerSegredoJogo();
  if (!segredo) {
    console.error('[api] configuração incompleta: GAME_SECRET');
    response.status(503).json({ error: 'unavailable' });
    return;
  }

  response.setHeader('Cache-Control', 'no-store');
  response.status(200).json({ sessionToken: emitirTokenSessao(segredo) });
}
