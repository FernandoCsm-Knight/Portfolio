import { memo } from 'react';
import { FaBrain, FaCube, FaGaugeHigh } from 'react-icons/fa6';
import { FANNAR_URL } from '../../data/seo';
import { useI18n } from '../../i18n/context';
import ScrollHint from './ScrollHint';

function Hero({ onPlay }) {
  const { t } = useI18n();
  const competencias = [
    /* O círculo de computação gráfica abre o minigame de torpedos sobre a cena
       3D — quando ela carregou; sem cena, `onPlay` não vem e o círculo é só
       um rótulo. */
    { label: t('hero.graphics'), Icone: FaCube, onClick: onPlay, actionLabel: t('game.playAria') },
    /* O círculo de IA leva ao Fannar, o site de interpretabilidade de modelos. */
    { label: t('hero.aiFannar'), Icone: FaBrain, href: FANNAR_URL, actionLabel: t('pricing.fannar') },
    { label: t('hero.performance'), Icone: FaGaugeHigh },
  ];
  return (
    <section id="home" className="hero-superficie">
      <div className="nome-superficie">
        <h1 aria-label="Fernando Dal' Maria">
          <a className="nome-link" href="/contact" aria-label={t('hero.nameContact')}>
            <span className="nome-palavra" aria-hidden="true">Fernando</span>
            <span className="nome-palavra nome-destaque" aria-hidden="true">Dal&apos;</span>
            <span className="nome-palavra nome-destaque" aria-hidden="true">Maria</span>
          </a>
        </h1>
        <span className="bolhas-nome" aria-hidden="true">
          <i /><i /><i /><i /><i /><i /><i /><i /><i />
        </span>
      </div>
      <p className="hero-tagline">{t('hero.tagline')}</p>
      <ul className="competencias-flutuantes" aria-label={t('hero.areas')}>
        {competencias.map(({ label, Icone, href, onClick, actionLabel }) => {
          if (href || onClick) {
            return (
              <li key={label} className="competencia-icone competencia-com-link" data-label={label}>
                {href ? (
                  <a className="competencia-link" href={href} aria-label={actionLabel}>
                    <Icone aria-hidden="true" />
                  </a>
                ) : (
                  <button className="competencia-link" type="button" onClick={onClick} aria-label={actionLabel}>
                    <Icone aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          }
          return (
            <li
              key={label}
              className="competencia-icone"
              aria-label={label}
              data-label={label}
              tabIndex="0"
            >
              <Icone aria-hidden="true" />
            </li>
          );
        })}
      </ul>
      <ScrollHint />
    </section>
  );
}

export default memo(Hero);
