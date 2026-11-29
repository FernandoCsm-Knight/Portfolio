import { useEffect, useRef } from 'react';
import { cancelarTorpedos, lancarTorpedo } from '../services/torpedo';

/**
 * Cursor submarino da home: a luz acompanha o mouse instantaneamente e o
 * veículo segue com lerp, apontando para o deslocamento restante. Alterna a
 * classe "alvo" quando o mouse está sobre um elemento interativo, dispara
 * torpedos no clique e rola a página ao encostar nas bordas.
 *
 * Só é montado na rota `/` (ver App.jsx): as outras páginas usam o cursor do
 * sistema. Sair da home desmonta o componente, e a limpeza abaixo devolve o
 * cursor nativo, cancela torpedos e para a rolagem pelas bordas.
 */
export function useCustomCursor() {
  const ringRef = useRef(null);

  useEffect(() => {
    const ring = ringRef.current;
    if (!ring) return undefined;

    const mobileMedia = matchMedia('(max-width: 760px)');
    const bolhasClique = new Set();

    function removerBolhaClique(bolha) {
      bolha.remove();
      bolhasClique.delete(bolha);
    }

    function handleMobileBubbleClick(e) {
      if (!mobileMedia.matches || e.button !== 0 || e.defaultPrevented) return;
      /* No modo de jogo o toque dispara torpedos (ver GameMode); bolhas no
         mesmo ponto só atrapalhariam a mira. */
      if (document.body.classList.contains('modo-jogo')) return;
      if (e.target instanceof Element
          && e.target.closest('a,button,input,textarea,select,[data-alvo]')) return;

      const quantidade = 5 + Math.floor(Math.random() * 3);
      for (let i = 0; i < quantidade; i++) {
        const bolha = document.createElement('span');
        const tamanho = 5 + Math.random() * 9;
        bolha.className = 'cursor-bolha-clique';
        bolha.setAttribute('aria-hidden', 'true');
        bolha.style.left = `${e.clientX + (Math.random() - 0.5) * 28}px`;
        bolha.style.top = `${e.clientY + (Math.random() - 0.5) * 18}px`;
        bolha.style.setProperty('--bolha-tamanho', `${tamanho}px`);
        bolha.style.setProperty('--bolha-deriva', `${(Math.random() - 0.5) * 62}px`);
        bolha.style.setProperty('--bolha-subida', `${-(e.clientY + tamanho + 24)}px`);
        bolha.style.setProperty('--bolha-duracao', `${2.7 + Math.random() * 1.5}s`);
        bolha.style.setProperty('--bolha-atraso', `${i * 0.045}s`);
        document.body.appendChild(bolha);
        bolhasClique.add(bolha);
        bolha.addEventListener('animationend', () => removerBolhaClique(bolha), { once: true });
      }
    }

    window.addEventListener('click', handleMobileBubbleClick);

    /* Em telas touch o cursor nem é exibido; não há motivo para manter um
       listener e um loop de animação ativos. */
    if (!matchMedia('(pointer: fine)').matches) {
      return () => {
        window.removeEventListener('click', handleMobileBubbleClick);
        bolhasClique.forEach(removerBolhaClique);
      };
    }

    const cur = {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      rx: window.innerWidth / 2,
      ry: window.innerHeight / 2,
      hover: false,
      fish: false,
      angle: 0,
      ativo: false,
      bloqueiaScroll: false,
    };
    let scrollRafId = null;
    let ultimoScroll = 0;

    function anunciarPosicaoSubmarino(active = cur.ativo) {
      window.dispatchEvent(new CustomEvent('ocean-submarine-move', {
        detail: { clientX: cur.rx, clientY: cur.ry, active },
      }));
    }

    function intensidadeRolagemBorda() {
      if (!cur.ativo || cur.bloqueiaScroll
          || document.documentElement.classList.contains('pagina-carregando')
          || document.body.classList.contains('modo-jogo')) return 0;
      const margem = Math.min(220, Math.max(130, window.innerHeight * 0.23));
      if (cur.ry < margem) return -Math.min(1, (margem - cur.ry) / margem);
      const inicioBase = window.innerHeight - margem;
      if (cur.ry > inicioBase) return Math.min(1, (cur.ry - inicioBase) / margem);
      return 0;
    }

    function pararRolagemBorda() {
      if (scrollRafId !== null) cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
      ultimoScroll = 0;
      document.documentElement.classList.remove('rolagem-cursor');
    }

    function animarRolagemBorda(agora) {
      const intensidade = intensidadeRolagemBorda();
      if (!intensidade) {
        pararRolagemBorda();
        return;
      }
      if (!ultimoScroll) {
        ultimoScroll = agora;
        scrollRafId = requestAnimationFrame(animarRolagemBorda);
        return;
      }
      const dt = Math.min((agora - ultimoScroll) / 1000, 0.04);
      ultimoScroll = agora;
      const modulo = Math.abs(intensidade);
      const velocidade = 110 * modulo + 900 * modulo * modulo;
      const limite = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const destino = Math.min(limite, Math.max(0, window.scrollY + Math.sign(intensidade) * velocidade * dt));
      if (Math.abs(destino - window.scrollY) < 0.01) {
        pararRolagemBorda();
        return;
      }
      window.scrollTo(0, destino);
      scrollRafId = requestAnimationFrame(animarRolagemBorda);
    }

    function sincronizarRolagemBorda() {
      if (!intensidadeRolagemBorda()) {
        pararRolagemBorda();
      } else if (scrollRafId === null) {
        document.documentElement.classList.add('rolagem-cursor');
        scrollRafId = requestAnimationFrame(animarRolagemBorda);
      }
    }

    let rafId = null;
    function animateRing() {
      cur.rx += (cur.x - cur.rx) * 0.18;
      cur.ry += (cur.y - cur.ry) * 0.18;
      anunciarPosicaoSubmarino();
      const dx = cur.x - cur.rx;
      const dy = cur.y - cur.ry;
      const distancia = Math.hypot(dx, dy);
      if (distancia > 0.35) {
        const targetAngle = Math.atan2(dy, dx);
        const angleDelta = Math.atan2(
          Math.sin(targetAngle - cur.angle),
          Math.cos(targetAngle - cur.angle),
        );
        cur.angle += angleDelta * 0.24;
      }
      const scale = cur.hover ? 1.14 : 1;
      ring.style.transform = `translate(${cur.rx}px,${cur.ry}px) translate(-50%,-50%) rotate(${cur.angle}rad) scale(${scale})`;
      ring.classList.toggle('movendo', distancia > 0.8);
      sincronizarRolagemBorda();

      /* O cursor volta a dormir ao convergir. Um novo pointermove o acorda. */
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
        rafId = requestAnimationFrame(animateRing);
      } else {
        rafId = null;
      }
    }

    function handlePointerMove(e) {
      /* O cursor do sistema só some no primeiro movimento, quando o submarino
         passa a existir no lugar dele. Escondê-lo já na montagem deixava a
         tela sem cursor nenhum ao voltar para a home pela navegação, até o
         mouse se mexer — o submarino nasce fora da tela. */
      if (!cur.ativo) {
        document.body.classList.add('cursor-personalizado');
        cur.rx = e.clientX;
        cur.ry = e.clientY;
      }
      cur.ativo = true;
      cur.x = e.clientX;
      cur.y = e.clientY;
      cur.hover = e.target instanceof Element && !!e.target.closest('a,button,[data-alvo]');
      cur.bloqueiaScroll = e.target instanceof Element
        && !!e.target.closest('a,button,input,textarea,select,[data-alvo],#sonar');
      ring.classList.toggle('alvo', cur.hover);
      if (rafId === null) rafId = requestAnimationFrame(animateRing);
    }

    function handlePointerLeave() {
      cur.ativo = false;
      anunciarPosicaoSubmarino(false);
      pararRolagemBorda();
    }

    function handleClick(e) {
      if (mobileMedia.matches) return;
      if (!cur.ativo || e.button !== 0 || e.defaultPrevented) return;
      if (e.target instanceof Element
          && e.target.closest('a,button,input,textarea,select,[data-alvo]')) return;

      lancarTorpedo({
        x: cur.rx + Math.cos(cur.angle) * 31,
        y: cur.ry + Math.sin(cur.angle) * 31,
        angulo: cur.angle,
      });
    }

    /* A cena do oceano avisa quando o submarino está sobre um peixe. */
    function handleCreatureHover(e) {
      cur.fish = Boolean(e.detail?.active);
      ring.classList.toggle('peixe', cur.fish);
      if (rafId === null) rafId = requestAnimationFrame(animateRing);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('click', handleClick);
    window.addEventListener('ocean-fish-hover', handleCreatureHover);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      pararRolagemBorda();
      document.body.classList.remove('cursor-personalizado');
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('click', handleClick);
      window.removeEventListener('click', handleMobileBubbleClick);
      window.removeEventListener('ocean-fish-hover', handleCreatureHover);
      anunciarPosicaoSubmarino(false);
      cancelarTorpedos();
      bolhasClique.forEach(removerBolhaClique);
    };
  }, []);

  return { ringRef };
}
