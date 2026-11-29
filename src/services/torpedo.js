/**
 * Voo de um torpedo em coordenadas de tela. Usado pelo cursor-submarino (PC)
 * e pelo lançador do modo de jogo (toque).
 *
 * A cada quadro o torpedo publica `ocean-torpedo-step`; a cena do oceano
 * responde marcando `detail.hit` quando ele atravessa uma criatura. O torpedo
 * some no acerto ou ao chegar à borda da tela.
 */

const VELOCIDADE_PX_S = 620;
const MARGEM_BORDA = 12;

/** Torpedos em voo, para que quem lança possa cancelar todos de uma vez. */
const ativos = new Set();

function remover(torpedo) {
  cancelAnimationFrame(torpedo.rafId);
  torpedo.elemento.remove();
  ativos.delete(torpedo);
}

function posicionar(torpedo) {
  torpedo.elemento.style.transform =
    `translate(${torpedo.x}px,${torpedo.y}px) translate(-50%,-50%) rotate(${torpedo.angulo}rad)`;
}

function animar(torpedo, agora) {
  const dt = Math.min((agora - torpedo.ultimoInstante) / 1000, 0.04);
  torpedo.ultimoInstante = agora;
  torpedo.x += torpedo.dx * VELOCIDADE_PX_S * dt;
  torpedo.y += torpedo.dy * VELOCIDADE_PX_S * dt;
  posicionar(torpedo);

  const impacto = { clientX: torpedo.x, clientY: torpedo.y, hit: false };
  window.dispatchEvent(new CustomEvent('ocean-torpedo-step', { detail: impacto }));
  const atingiuBorda = torpedo.x <= MARGEM_BORDA || torpedo.x >= window.innerWidth - MARGEM_BORDA
    || torpedo.y <= MARGEM_BORDA || torpedo.y >= window.innerHeight - MARGEM_BORDA;
  if (impacto.hit || atingiuBorda) {
    remover(torpedo);
    return;
  }
  torpedo.rafId = requestAnimationFrame((tempo) => animar(torpedo, tempo));
}

/**
 * Lança um torpedo de (x, y) na direção `angulo` (radianos, 0 = direita).
 * Publica `ocean-torpedo-fired`, que o modo de jogo usa para a precisão.
 *
 * @returns {() => void} cancela este torpedo
 */
export function lancarTorpedo({ x, y, angulo }) {
  const elemento = document.createElement('span');
  elemento.className = 'cursor-torpedo';
  elemento.setAttribute('aria-hidden', 'true');
  document.body.appendChild(elemento);
  const torpedo = {
    elemento,
    x,
    y,
    dx: Math.cos(angulo),
    dy: Math.sin(angulo),
    angulo,
    ultimoInstante: performance.now(),
    rafId: null,
  };
  posicionar(torpedo);
  ativos.add(torpedo);
  torpedo.rafId = requestAnimationFrame((tempo) => animar(torpedo, tempo));
  window.dispatchEvent(new CustomEvent('ocean-torpedo-fired'));
  return () => remover(torpedo);
}

/** Remove todos os torpedos em voo. */
export function cancelarTorpedos() {
  ativos.forEach(remover);
}
