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

/**
 * Esbarrões não têm intervalo mínimo: passar o submarino por um cardume toca
 * vários peixes em sequência, às vezes no mesmo quadro. O que os limita é a
 * trava de cada peixe na cena e o teto de eventos por partida.
 */
export const INTERVALO_MINIMO_ESBARRAO_S = 0;

/** Teto plausível de acertos por segundo, na média da partida. */
export const ACERTOS_POR_SEGUNDO_MAX = 4;

export const ACERTOS_MAX = Math.floor(DURACAO_S * ACERTOS_POR_SEGUNDO_MAX);

/** Valor-base de um acerto de torpedo no instante `t` (s): 10 na superfície, 50 no fundo. */
export function pontosNoTempo(t) {
  const progresso = Math.min(1, Math.max(0, t / DURACAO_S));
  return 10 + Math.round(40 * progresso);
}

/**
 * Valor-base de um esbarrão (passar o submarino por um peixe) no instante `t`:
 * metade do torpedo. Esbarrar é bem mais fácil que mirar — o raio de contato
 * inclui o tamanho do submarino —, então vale menos para o torpedo continuar
 * sendo o melhor jeito de pontuar.
 */
export function pontosEsbarraoNoTempo(t) {
  return Math.round(pontosNoTempo(t) / 2);
}

/**
 * Junta torpedos e esbarrões numa linha do tempo só, na ordem em que a conta
 * do combo os vê. Empate de instante: torpedo primeiro — qualquer regra serve,
 * desde que cliente e servidor usem a mesma.
 */
function linhaDoTempo(acertos, esbarroes) {
  return [
    ...acertos.map((t) => ({ t, valor: pontosNoTempo(t), ordem: 0 })),
    ...esbarroes.map((t) => ({ t, valor: pontosEsbarraoNoTempo(t), ordem: 1 })),
  ].sort((a, b) => a.t - b.t || a.ordem - b.ordem);
}

/**
 * Calcula a pontuação de uma partida. Torpedos e esbarrões encadeiam o mesmo
 * combo; cada evento vale o seu valor-base vezes o multiplicador vigente.
 *
 * @param {number[]} acertos tempos dos acertos de torpedo, em segundos desde o início, em ordem
 * @param {number[]} [esbarroes] tempos dos esbarrões, em ordem
 * @returns {{ pontos: number, maiorCombo: number }}
 */
export function pontuar(acertos, esbarroes = []) {
  let pontos = 0;
  let combo = 0;
  let maiorCombo = 0;
  let anterior = -Infinity;
  for (const { t, valor } of linhaDoTempo(acertos, esbarroes)) {
    combo = t - anterior <= COMBO_JANELA_S ? combo + 1 : 1;
    maiorCombo = Math.max(maiorCombo, combo);
    pontos += valor * Math.min(combo, COMBO_MAX);
    anterior = t;
  }
  return { pontos, maiorCombo };
}

/** Multiplicador vigente depois do acerto em `t`, dado o combo até ali — para o HUD. */
export function multiplicador(combo) {
  return Math.min(Math.max(combo, 1), COMBO_MAX);
}

/**
 * Confere se uma lista de eventos (acertos de torpedo ou esbarrões — cada
 * lista é conferida por si) é fisicamente plausível. Não prova que a partida
 * foi jogada — nada no navegador prova isso —, só recusa o que nenhum jogador
 * conseguiria fazer.
 *
 * @param {number} [intervaloMinimo] INTERVALO_MINIMO_S para torpedos,
 *   INTERVALO_MINIMO_ESBARRAO_S para esbarrões
 * @returns {boolean}
 */
export function validarAcertos(acertos, intervaloMinimo = INTERVALO_MINIMO_S) {
  if (!Array.isArray(acertos) || acertos.length > ACERTOS_MAX) return false;
  let anterior = -Infinity;
  for (const t of acertos) {
    if (typeof t !== 'number' || !Number.isFinite(t)) return false;
    if (t < 0 || t > DURACAO_S) return false;
    if (t < anterior || t - anterior < intervaloMinimo) return false;
    anterior = t;
  }
  return true;
}
