import { memo } from 'react';
import { COMBO_MAX } from '../../../shared/gameScoring.js';
import { useI18n } from '../../i18n/context';

function formatarTempo(segundos) {
  const s = Math.max(0, segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Placar da partida, com o botão de fechar como último item do painel. Os
 * números mudam a ~10Hz, então ficam fora da árvore de acessibilidade (como o
 * HUD de profundidade): um leitor de tela anunciaria cada décimo de segundo.
 * O resultado final é anunciado pela tela de fim.
 */
function GameHud({ hud, onQuit, hint, mostrarDica }) {
  const { t, localeTag } = useI18n();
  const precisao = hud.disparos > 0 ? Math.round((hud.acertos / hud.disparos) * 100) : 0;

  return (
    <>
      <div className="jogo-hud">
        <div className="jogo-hud-numeros" aria-hidden="true">
          <div className="jogo-hud-item jogo-hud-pontos">
            <span>{t('game.score')}</span>
            <strong>{hud.pontos.toLocaleString(localeTag)}</strong>
          </div>
          <div className={`jogo-hud-item jogo-hud-combo${hud.combo > 1 ? ' ativo' : ''}`}>
            <span>{t('game.combo')}</span>
            <strong>×{Math.min(Math.max(hud.combo, 1), COMBO_MAX)}</strong>
          </div>
          <div className={`jogo-hud-item${hud.restante <= 10 ? ' urgente' : ''}`}>
            <span>{t('game.time')}</span>
            <strong>{formatarTempo(hud.restante)}</strong>
          </div>
          <div className="jogo-hud-item">
            <span>{t('game.accuracy')}</span>
            <strong>{precisao}%</strong>
          </div>
        </div>
        <button className="jogo-fechar" type="button" onClick={onQuit} aria-label={t('game.quitAria')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m7 7 10 10M17 7 7 17" />
          </svg>
        </button>
      </div>
      {mostrarDica && <p className="jogo-dica">{hint}</p>}
    </>
  );
}

export default memo(GameHud);
