import { Buffer } from 'node:buffer';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

/* Arquivo com `_` na frente: não vira rota na Vercel. Código compartilhado
   por /api/game-start e /api/score.

   O token de sessão é `payload.assinatura`, ambos em base64url, com a
   assinatura HMAC-SHA256 do payload sob GAME_SECRET. Ele carrega só o id da
   partida e o instante em que ela começou: é o que permite ao servidor exigir
   que uma partida de 90 s tenha durado de fato ~90 s no relógio dele, e que
   cada partida entre no ranking uma vez só (session_id é UNIQUE no banco). */

export function lerSegredoJogo() {
  return process.env.GAME_SECRET?.trim() || null;
}

function assinar(payload, segredo) {
  return createHmac('sha256', segredo).update(payload).digest('base64url');
}

export function emitirTokenSessao(segredo, agora = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ id: randomUUID(), inicio: agora })).toString('base64url');
  return `${payload}.${assinar(payload, segredo)}`;
}

/**
 * Confere a assinatura e devolve `{ id, inicio }`, ou `null` se o token for
 * malformado ou adulterado.
 */
export function lerTokenSessao(token, segredo) {
  if (typeof token !== 'string' || token.length > 512) return null;
  const [payload, assinatura, sobra] = token.split('.');
  if (!payload || !assinatura || sobra !== undefined) return null;

  const esperada = Buffer.from(assinar(payload, segredo));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;

  try {
    const dados = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof dados?.id !== 'string' || !Number.isFinite(dados?.inicio)) return null;
    return { id: dados.id, inicio: dados.inicio };
  } catch {
    return null;
  }
}
