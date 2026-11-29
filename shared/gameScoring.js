/**
 * Regras de pontuação do minigame de torpedos da home.
 *
 * Fica em shared/ pelo mesmo motivo de contactSeal.js: as duas pontas precisam
 * da MESMA conta. O navegador usa para o placar ao vivo; /api/score usa para
 * recalcular a pontuação a partir dos tempos dos acertos — o número que o
 * cliente mostra nunca é o que vai para o ranking.
 *
 * A pontuação depende só do instante de cada acerto, não da espécie atingida:
 * a espécie de cada peixe muda pela posição dele na tela durante a descida, e o
 * servidor não teria como conferir isso. Já a profundidade é função do tempo
 * (a câmera desce sozinha durante a partida), então "acerto no fundo vale
 * mais" continua verificável.
 */

/** Duração da partida, em segundos. A câmera vai da superfície ao abismo nesse intervalo. */
export const DURACAO_S = 90;

/** Acertos separados por menos que isto encadeiam o combo. */
export const COMBO_JANELA_S = 2.5;

/** Teto do multiplicador de combo. */
export const COMBO_MAX = 5;

/** Intervalo mínimo plausível entre dois acertos (s). O torpedo leva tempo para voar. */
export const INTERVALO_MINIMO_S = 0.12;

/** Teto plausível de acertos por segundo, na média da partida. */
export const ACERTOS_POR_SEGUNDO_MAX = 4;

export const ACERTOS_MAX = Math.floor(DURACAO_S * ACERTOS_POR_SEGUNDO_MAX);

/** Valor-base de um acerto no instante `t` (s): 10 na superfície, 50 no fundo. */
export function pontosNoTempo(t) {
  const progresso = Math.min(1, Math.max(0, t / DURACAO_S));
  return 10 + Math.round(40 * progresso);
}

/**
 * Calcula a pontuação de uma partida.
 *
 * @param {number[]} acertos tempos dos acertos, em segundos desde o início, em ordem
 * @returns {{ pontos: number, maiorCombo: number }}
 */
export function pontuar(acertos) {
  let pontos = 0;
  let combo = 0;
  let maiorCombo = 0;
  let anterior = -Infinity;
  for (const t of acertos) {
    combo = t - anterior <= COMBO_JANELA_S ? combo + 1 : 1;
    maiorCombo = Math.max(maiorCombo, combo);
    pontos += pontosNoTempo(t) * Math.min(combo, COMBO_MAX);
    anterior = t;
  }
  return { pontos, maiorCombo };
}

/** Multiplicador vigente depois do acerto em `t`, dado o combo até ali — para o HUD. */
export function multiplicador(combo) {
  return Math.min(Math.max(combo, 1), COMBO_MAX);
}

/**
 * Confere se a lista de acertos é fisicamente plausível. Não prova que a
 * partida foi jogada — nada no navegador prova isso —, só recusa o que nenhum
 * jogador conseguiria fazer.
 *
 * @returns {boolean}
 */
export function validarAcertos(acertos) {
  if (!Array.isArray(acertos) || acertos.length > ACERTOS_MAX) return false;
  let anterior = -Infinity;
  for (const t of acertos) {
    if (typeof t !== 'number' || !Number.isFinite(t)) return false;
    if (t < 0 || t > DURACAO_S) return false;
    if (t - anterior < INTERVALO_MINIMO_S) return false;
    anterior = t;
  }
  return true;
}
