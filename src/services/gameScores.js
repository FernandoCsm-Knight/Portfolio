import { obterTokenRecaptcha } from './recaptcha';
import { requireSupabase, requireSupabasePublic, supabaseConfigured, unwrap } from './supabase';

export const rankingConfigured = supabaseConfigured;

const CHAVE_RECORDE = 'jogo-torpedos:recorde';

/** Top 10 aprovado. Cliente público: o ranking mostra o que qualquer visitante vê. */
export async function listTopScores({ signal } = {}) {
  let query = requireSupabasePublic()
    .from('game_scores')
    .select('id,name,score,hits,shots,max_combo,created_at')
    .order('score', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(10);
  if (signal) query = query.abortSignal(signal);
  return unwrap(query);
}

/**
 * Abre a partida no servidor. Devolve o token de sessão, ou `null` se o
 * ranking estiver indisponível — a partida segue, só não pode ser enviada.
 */
export async function startGameSession() {
  try {
    const resposta = await fetch('/api/game-start', { method: 'POST' });
    if (!resposta.ok) return null;
    const { sessionToken } = await resposta.json();
    return typeof sessionToken === 'string' ? sessionToken : null;
  } catch {
    return null;
  }
}

/**
 * Envia a partida. Vão os instantes dos acertos de torpedo e dos esbarrões, não
 * a pontuação: o servidor refaz a conta com shared/gameScoring.js.
 *
 * @throws {Error} `SCORE_<status>` quando o servidor recusa
 */
export async function submitScore({ sessionToken, name, hits, bumps, shots }) {
  const token = await obterTokenRecaptcha('score');
  const resposta = await fetch('/api/score', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, sessionToken, name, hits, bumps, shots }),
  });
  if (!resposta.ok) {
    const detalhe = await resposta.json().catch(() => null);
    console.error('[score] envio recusado:', resposta.status, detalhe ?? '');
    throw new Error(`SCORE_${resposta.status}`);
  }
  return resposta.json();
}

export function lerRecorde() {
  try {
    return Number(localStorage.getItem(CHAVE_RECORDE)) || 0;
  } catch {
    return 0;
  }
}

/** Grava `pontos` se for recorde. Devolve `true` quando bateu o anterior. */
export function registrarRecorde(pontos) {
  const anterior = lerRecorde();
  if (pontos <= anterior) return false;
  try {
    localStorage.setItem(CHAVE_RECORDE, String(pontos));
  } catch {
    /* sem armazenamento (modo privado): o recorde só vale nesta partida */
  }
  return true;
}

/* ===== moderação (/admin) ===== */

export async function listScoresForModeration(status = 'pending') {
  return unwrap(requireSupabase()
    .from('game_scores')
    .select('id,name,score,hits,bumps,shots,max_combo,created_at,moderation_status')
    .eq('moderation_status', status)
    .order(status === 'pending' ? 'created_at' : 'score', { ascending: false })
    .limit(100));
}

export async function moderateScore(id, moderationStatus) {
  return unwrap(requireSupabase()
    .from('game_scores')
    .update({ moderation_status: moderationStatus })
    .eq('id', id)
    .select('id,moderation_status')
    .single());
}

export async function deleteScore(id) {
  return unwrap(requireSupabase()
    .from('game_scores')
    .delete()
    .eq('id', id)
    .select('id'));
}
