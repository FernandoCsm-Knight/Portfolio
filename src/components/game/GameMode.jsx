import { useCallback, useEffect, useRef, useState } from 'react';
import { GiSubmarine } from 'react-icons/gi';
import {
  ACERTOS_MAX,
  COMBO_JANELA_S,
  DURACAO_S,
  INTERVALO_MINIMO_ESBARRAO_S,
  INTERVALO_MINIMO_S,
  multiplicador,
  pontosEsbarraoNoTempo,
  pontosNoTempo,
  pontuar,
} from '../../../shared/gameScoring.js';
import { lerRecorde, registrarRecorde, startGameSession } from '../../services/gameScores';
import { cancelarTorpedos, lancarTorpedo } from '../../services/torpedo';
import { useI18n } from '../../i18n/context';
import GameHud from './GameHud';
import GameResult from './GameResult';

const PASSO_CONTAGEM_MS = 800;
const HUD_INICIAL = { pontos: 0, combo: 0, restante: DURACAO_S, acertos: 0, disparos: 0 };

/* Um torpedo que acerta ou um esbarrão que conta: cada tipo tem a própria
   lista (o servidor confere uma de cada vez), mas os dois encadeiam o mesmo
   combo, que só olha para o evento anterior, seja qual for. */
const EVENTOS = {
  acerto: { evento: 'ocean-creature-hit', valor: pontosNoTempo, intervalo: INTERVALO_MINIMO_S },
  esbarrao: { evento: 'ocean-creature-bump', valor: pontosEsbarraoNoTempo, intervalo: INTERVALO_MINIMO_ESBARRAO_S },
};

function anunciarProfundidade(ativo, progresso = 0) {
  window.dispatchEvent(new CustomEvent('ocean-game-depth', { detail: { ativo, progresso } }));
}

/* O cursor-submarino só dispara com mouse e acima de 760px (ver
   useCustomCursor). Fora disso, o jogo traz o próprio lançador: um submarino
   fixo embaixo da tela que atira na direção do toque. */
function precisaLancadorProprio() {
  return !matchMedia('(pointer: fine)').matches || matchMedia('(max-width: 760px)').matches;
}

/**
 * Modo de jogo da home: a página do portfólio some, a câmera desce sozinha
 * pela cena e cada criatura atingida por um torpedo vale pontos. Montado por
 * HomePage enquanto o jogo está aberto; desmontar devolve a home ao normal.
 */
export default function GameMode({ onExit }) {
  const { t } = useI18n();
  const [fase, setFase] = useState('contagem');
  const [partida, setPartida] = useState(0);
  const [contagem, setContagem] = useState(3);
  const [hud, setHud] = useState(HUD_INICIAL);
  const [resultado, setResultado] = useState(null);
  const [lancadorProprio] = useState(precisaLancadorProprio);
  const [mira, setMira] = useState(-Math.PI / 2);
  const sessaoRef = useRef(null);

  /* Entrada e saída do modo: esconde a página, trava a rolagem e devolve tudo
     ao desmontar. */
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.body.classList.add('modo-jogo');
    return () => {
      document.body.classList.remove('modo-jogo');
      cancelarTorpedos();
      anunciarProfundidade(false);
    };
  }, []);

  useEffect(() => {
    function aoTeclar(event) {
      if (event.key === 'Escape') onExit();
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [onExit]);

  /* Contagem regressiva. A sessão no servidor abre em paralelo: quando a
     contagem acaba, o token normalmente já chegou. */
  useEffect(() => {
    if (fase !== 'contagem') return undefined;
    sessaoRef.current = startGameSession();
    anunciarProfundidade(true, 0);
    setContagem(3);
    let restante = 3;
    const intervalo = window.setInterval(() => {
      restante -= 1;
      setContagem(restante);
      if (restante < 0) {
        window.clearInterval(intervalo);
        setFase('jogando');
      }
    }, PASSO_CONTAGEM_MS);
    return () => window.clearInterval(intervalo);
  }, [fase, partida]);

  /* A partida em si. Estado vivo em variáveis locais; o React só recebe o
     placar a ~10Hz, para não reconciliar a árvore a cada quadro. */
  useEffect(() => {
    if (fase !== 'jogando') return undefined;

    const listas = { acerto: [], esbarrao: [] };
    let ultimoEvento = -Infinity;
    let disparos = 0;
    let pontos = 0;
    let combo = 0;
    let tempo = 0;
    let ultimoInstante = performance.now();
    let ultimoHud = 0;
    let rafId = null;
    let encerrada = false;

    function registrar(tipo) {
      const lista = listas[tipo];
      if (tempo > DURACAO_S || lista.length >= ACERTOS_MAX) return;
      /* Arredondado a milissegundos antes de qualquer conta: é este valor que
         vai ao servidor, e as comparações daqui precisam bater com as dele. */
      const instante = Number(tempo.toFixed(3));
      /* Dois torpedos podem acertar no mesmo quadro. O servidor recusa a
         partida inteira com torpedos a menos de INTERVALO_MINIMO_S, então o
         segundo fica só na explosão, sem pontuar. A folga de 5ms absorve o
         erro de ponto flutuante da subtração. Esbarrões não têm intervalo:
         todos contam, até vários no mesmo quadro. */
      const { intervalo } = EVENTOS[tipo];
      if (intervalo > 0 && instante - (lista.at(-1) ?? -Infinity) < intervalo + 0.005) return;
      combo = instante - ultimoEvento <= COMBO_JANELA_S ? combo + 1 : 1;
      pontos += EVENTOS[tipo].valor(instante) * multiplicador(combo);
      ultimoEvento = instante;
      lista.push(instante);
    }
    const aoAcertar = () => registrar('acerto');
    const aoEsbarrar = () => registrar('esbarrao');

    function aoDisparar() {
      disparos += 1;
    }

    function encerrar() {
      encerrada = true;
      cancelarTorpedos();
      const { acerto: acertos, esbarrao: esbarroes } = listas;
      /* A pontuação final sai da mesma conta que o servidor refaz: o placar
         ao vivo é só uma prévia. */
      const final = pontuar(acertos, esbarroes);
      const recordeAnterior = lerRecorde();
      const novoRecorde = registrarRecorde(final.pontos);
      setResultado({
        pontos: final.pontos,
        maiorCombo: final.maiorCombo,
        acertos: [...acertos],
        esbarroes: [...esbarroes],
        disparos: Math.max(disparos, acertos.length),
        recorde: Math.max(recordeAnterior, final.pontos),
        novoRecorde,
      });
      setFase('resultado');
    }

    function quadro(agora) {
      if (encerrada) return;
      rafId = requestAnimationFrame(quadro);
      const dt = Math.min((agora - ultimoInstante) / 1000, 0.1);
      ultimoInstante = agora;
      /* Aba oculta pausa a partida: o relógio só anda com alguém olhando. */
      if (document.hidden) return;
      tempo = Math.min(DURACAO_S, tempo + dt);
      anunciarProfundidade(true, tempo / DURACAO_S);

      if (agora - ultimoHud >= 100) {
        ultimoHud = agora;
        const comboVivo = tempo - ultimoEvento <= COMBO_JANELA_S ? combo : 0;
        setHud({
          pontos,
          combo: comboVivo,
          restante: Math.ceil(DURACAO_S - tempo),
          acertos: listas.acerto.length,
          disparos,
        });
      }
      if (tempo >= DURACAO_S) encerrar();
    }

    window.addEventListener(EVENTOS.acerto.evento, aoAcertar);
    window.addEventListener(EVENTOS.esbarrao.evento, aoEsbarrar);
    window.addEventListener('ocean-torpedo-fired', aoDisparar);
    rafId = requestAnimationFrame(quadro);

    return () => {
      encerrada = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener(EVENTOS.acerto.evento, aoAcertar);
      window.removeEventListener(EVENTOS.esbarrao.evento, aoEsbarrar);
      window.removeEventListener('ocean-torpedo-fired', aoDisparar);
    };
  }, [fase, partida]);

  const disparar = useCallback((event) => {
    if (fase !== 'jogando' || !event.isPrimary) return;
    event.preventDefault();
    const origemX = window.innerWidth / 2;
    const origemY = window.innerHeight - 70;
    const angulo = Math.atan2(event.clientY - origemY, event.clientX - origemX);
    setMira(angulo);
    lancarTorpedo({
      x: origemX + Math.cos(angulo) * 34,
      y: origemY + Math.sin(angulo) * 34,
      angulo,
    });
  }, [fase]);

  const jogarDeNovo = useCallback(() => {
    setResultado(null);
    setHud(HUD_INICIAL);
    setPartida((n) => n + 1);
    setFase('contagem');
  }, []);

  return (
    <div className="jogo" data-fase={fase}>
      {lancadorProprio && fase !== 'resultado' && (
        <>
          <div className="jogo-area-toque" onPointerDown={disparar} aria-hidden="true" />
          <div
            className="jogo-lancador"
            aria-hidden="true"
            style={{ transform: `translateX(-50%) rotate(${mira + Math.PI / 2}rad)` }}
          >
            <GiSubmarine />
          </div>
        </>
      )}

      {fase !== 'resultado' && (
        <GameHud
          hud={hud}
          onQuit={onExit}
          hint={lancadorProprio ? t('game.hintTouch') : t('game.hintPointer')}
          mostrarDica={fase === 'contagem'}
        />
      )}

      {fase === 'contagem' && (
        <div className="jogo-contagem" role="status" key={contagem}>
          {contagem > 0 ? contagem : t('game.go')}
        </div>
      )}

      {fase === 'resultado' && resultado && (
        <GameResult
          resultado={resultado}
          sessao={sessaoRef.current}
          onAgain={jogarDeNovo}
          onExit={onExit}
        />
      )}
    </div>
  );
}
