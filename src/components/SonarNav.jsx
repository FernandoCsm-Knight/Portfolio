import { memo, useEffect, useRef } from 'react';
import { FaTimes } from 'react-icons/fa';
import { GiAnchor, GiPeriscope, GiRadarSweep, GiSubmarine, GiTreasureMap } from 'react-icons/gi';
import { NAV_ITEMS } from '../data/navItems';
import { useSonarNav } from '../hooks/useSonarNav';
import { useI18n } from '../i18n/context';

const CX = 240, CY = 240, R_ITEM = 140, R_ITEM_MOBILE = 196;

/* Uma volta da varredura, em segundos. A rotação (CSS) e o apito de cada
   botão leem este mesmo número — ver --varredura-s no #sonar. */
const VOLTA_S = 7;
/* Onde fica a linha da varredura dentro do cônico (ver `#sonar .varredura`),
   em graus a partir do topo, no sentido horário. */
const LINHA_VARREDURA_GRAUS = 300;

/**
 * Quanto tempo depois de o menu abrir a linha da varredura cruza um botão.
 * `angulo` é o do SVG (a partir da direita, horário); o cônico conta a partir
 * do topo, daí os +90°. A rotação começa junto com o `.aberto`, então o
 * atraso fica em sincronia com ela a cada volta.
 */
function atrasoDoApito(angulo) {
  const doTopo = angulo + 90;
  const graus = (((doTopo - LINHA_VARREDURA_GRAUS) % 360) + 360) % 360;
  return `${((graus / 360) * VOLTA_S).toFixed(3)}s`;
}
const ICONES = {
  '#home': GiSubmarine,
  'about': GiPeriscope,
  'projects': GiTreasureMap,
  'contact': GiAnchor,
};

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const maior = i % 15 === 0;
  const meio = i % 5 === 0;
  const r2 = 196 - (maior ? 12 : meio ? 7 : 3.5);
  return {
    key: i,
    x1: CX + Math.cos(a) * 196,
    y1: CY + Math.sin(a) * 196,
    x2: CX + Math.cos(a) * r2,
    y2: CY + Math.sin(a) * r2,
    strokeWidth: maior ? 1.6 : meio ? 1 : 0.6,
    strokeOpacity: maior ? 0.7 : meio ? 0.42 : 0.22,
  };
});
function SonarNav({ route }) {
  const { t } = useI18n();
  const { open, activeHref, abertoPorProximidade, alternarPeloBotao, fechar } = useSonarNav(
    NAV_ITEMS,
    route,
  );

  /* Com o menu aberto pela aproximação do mouse, afastá-lo já fecha: o X fica
     no centro do sonar sem função. Some nesse caso — mas continua presente
     quando a abertura veio do botão (toque/teclado), onde é a única saída. */
  const ocultarBotao = open && abertoPorProximidade;

  /* o fechamento é adiado para a âncora terminar de "acender"; sem cancelar no
     unmount o timer sobrevive ao componente e dispara setState no vazio. */
  const timerFechar = useRef(null);
  useEffect(() => () => clearTimeout(timerFechar.current), []);
  function fecharAposNavegar() {
    clearTimeout(timerFechar.current);
    timerFechar.current = setTimeout(fechar, 350);
  }

  return (
    <>
      <nav
        id="sonar"
        className={open ? 'aberto' : ''}
        style={{ '--varredura-s': `${VOLTA_S}s` }}
        aria-label={t('nav.label')}
        aria-hidden={!open}
        inert={!open}
      >
        <svg viewBox="0 0 480 480" aria-hidden="true">
          <defs>
            <radialGradient id="marFundo" cx="42%" cy="38%" r="72%">
              <stop offset="0%" stopColor="#0d3a44" />
              <stop offset="55%" stopColor="#072330" />
              <stop offset="100%" stopColor="#03101c" />
            </radialGradient>
          </defs>
          <circle cx="240" cy="240" r="196" fill="url(#marFundo)" />
          <circle cx="240" cy="240" r="196" fill="none" stroke="#858e91" strokeWidth="1.6" strokeOpacity=".6" />
          <circle cx="240" cy="240" r="214" fill="none" stroke="#858e91" strokeWidth=".6" strokeOpacity=".22" strokeDasharray="2 9" />
          <circle cx="240" cy="240" r="132" fill="none" stroke="#38bde3" strokeWidth=".6" strokeOpacity=".2" strokeDasharray="3 8" />
          <circle cx="240" cy="240" r="66" fill="none" stroke="#38bde3" strokeWidth=".5" strokeOpacity=".16" />
          <g>
            {TICKS.map((tk) => (
              <line
                key={tk.key}
                x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2}
                stroke="#858e91" strokeWidth={tk.strokeWidth} strokeOpacity={tk.strokeOpacity}
              />
            ))}
          </g>
          <circle cx="240" cy="240" r="4" fill="#aeb5b7" />
        </svg>
        {/* A varredura é uma camada à parte, e não um setor do SVG: um
            gradiente cônico deixa o rastro esmaecer atrás da linha, como na
            página de valores. O setor antigo tinha gradiente linear e girava
            como uma fatia uniforme, com as duas bordas duras. */}
        <div className="varredura" aria-hidden="true" />
        {NAV_ITEMS.map((it, i) => {
          const a = (it.ang * Math.PI) / 180;
          const mobileGraus = 200 + (140 * i) / Math.max(1, NAV_ITEMS.length - 1);
          const mobileAngle = (mobileGraus * Math.PI) / 180;
          const ativa = activeHref === it.href;
          const Icone = ICONES[it.href] ?? GiRadarSweep;
          const labelKey = { '#home': 'home', about: 'about', projects: 'projects', contact: 'contact' }[it.href];
          const label = t(`nav.${labelKey}`);
          return (
            <a
              key={it.href}
              className={`item${ativa ? ' ativa' : ''}`}
              href={`/${it.href}`}
              style={{
                left: `${(CX + Math.cos(a) * R_ITEM) / 4.8}%`,
                top: `${(CY + Math.sin(a) * R_ITEM) / 4.8}%`,
                '--mobile-left': `${(CX + Math.cos(mobileAngle) * R_ITEM_MOBILE) / 4.8}%`,
                '--mobile-top': `${(CY + Math.sin(mobileAngle) * R_ITEM_MOBILE) / 4.8}%`,
                '--atraso': `${i * 0.05}s`,
                '--apito': atrasoDoApito(it.ang),
                '--apito-mobile': atrasoDoApito(mobileGraus),
              }}
              onClick={fecharAposNavegar}
              aria-label={label}
              title={label}
            >
              <Icone aria-hidden="true" />
              <span>{label}</span>
            </a>
          );
        })}
      </nav>
      <button
        id="btn-sonar"
        className={ocultarBotao ? 'oculto' : ''}
        aria-label={open ? t('nav.close') : t('nav.open')}
        aria-controls="sonar"
        aria-expanded={open}
        inert={ocultarBotao}
        onClick={alternarPeloBotao}
      >
        {open ? <FaTimes aria-hidden="true" /> : <GiRadarSweep aria-hidden="true" />}
      </button>
    </>
  );
}

export default memo(SonarNav);
