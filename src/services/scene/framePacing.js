/**
 * Calibração de fluidez compartilhada pelas três cenas WebGL (oceano, sobre,
 * mapa de projetos). Antes só a home tinha estas proteções; as outras duas
 * repetiam um teto de fps sem tolerância e não reagiam a GPU fraca.
 */

/**
 * Teto de fps estável para o loop de `requestAnimationFrame`.
 *
 * 60 divide 60Hz e 120Hz (45 não dividia nenhum dos dois e produzia judder);
 * com movimento reduzido, 30. Os timestamps do rAF oscilam ~1ms: sem folga,
 * um quadro que chega a 16,5ms de um intervalo de 16,7 é pulado e o seguinte
 * sai com o dobro do tempo — o ritmo vira 16/33/16/33, pior que um teto
 * estável. A grade de tempo avança em passos fixos para manter o ritmo médio;
 * depois de uma pausa longa (aba oculta, travada) recomeça do agora.
 *
 * Devolve `deveDesenhar(now)`, a ser chamado com o timestamp do rAF.
 */
export function createFramePacer(reducedMotion = false) {
  const intervalo = reducedMotion ? 1000 / 30 : 1000 / 60;
  const tolerancia = 2;
  let ultimo = 0;

  return function deveDesenhar(now) {
    const decorrido = now - ultimo;
    if (decorrido < intervalo - tolerancia) return false;
    ultimo = decorrido > intervalo * 2 ? now : ultimo + intervalo;
    return true;
  };
}

/**
 * Resolução interna adaptativa: se o dispositivo não sustenta o orçamento de
 * quadro, reduz gradualmente só a escala do pixel ratio. Geometria e número
 * de partículas permanecem iguais; quando há folga, a nitidez volta em passos
 * pequenos para evitar oscilações.
 *
 * `amostrar(dt, agora)` recebe o dt em segundos e devolve `true` quando a
 * escala mudou — aí quem chamou reaplica `setPixelRatio`/`setSize`.
 */
export function createAdaptiveResolution({ reducedMotion = false, escalaMinima = 0.85 } = {}) {
  // Com movimento reduzido o loop roda a 30 fps. Seus 33 ms normais não devem
  // ser confundidos com perda de desempenho de uma cena de 60 fps.
  const intervaloAlvo = reducedMotion ? 1 / 30 : 1 / 60;
  const limiteLento = reducedMotion ? 1 / 26 : 1 / 45;
  const limiteRapido = reducedMotion ? 1 / 29 : 1 / 54;

  let escala = 1;
  let mediaTempoFrame = intervaloAlvo;
  let ultimoAjuste = performance.now();
  let framesDesdeAjuste = 0;

  return {
    get escala() {
      return escala;
    },
    /** Recomeça a janela de medição — chamar depois do aquecimento, para
     *  que o tempo de carregamento não conte como quadros lentos. */
    reiniciar(agora = performance.now()) {
      mediaTempoFrame = intervaloAlvo;
      ultimoAjuste = agora;
      framesDesdeAjuste = 0;
    },
    amostrar(dt, agora) {
      mediaTempoFrame += (dt - mediaTempoFrame) * 0.035;
      framesDesdeAjuste++;
      if (agora - ultimoAjuste <= 2600 || framesDesdeAjuste <= 55) return false;

      const anterior = escala;
      if (mediaTempoFrame > limiteLento && escala > escalaMinima) {
        escala = Math.max(escalaMinima, escala - 0.15);
      } else if (mediaTempoFrame < limiteRapido && escala < 1) {
        escala = Math.min(1, escala + 0.1);
      }
      ultimoAjuste = agora;
      framesDesdeAjuste = 0;
      return escala !== anterior;
    },
  };
}
