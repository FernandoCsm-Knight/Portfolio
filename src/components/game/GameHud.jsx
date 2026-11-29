import { memo } from 'react';
import { COMBO_MAX } from '../../../shared/gameScoring.js';
import { useI18n } from '../../i18n/context';

function formatarTempo(segundos) {
  const s = Math.max(0, segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Placar da partida. Os números mudam a ~10Hz, então ficam fora da árvore de
 * acessibilidade (como o HUD de profundidade): um leitor de tela anunciaria
 * cada décimo de segundo. O resultado final é anunciado pela tela de fim.
 */
function GameHud({ hud, onQuit, hint, mostrarDica }) {
  const { t, localeTag } = useI18n();
  const precisao = hud.disparos > 0 ? Math.round((hud.acertos / hud.disparos) * 100) : 0;

  return (
    <>
      <div className="jogo-hud" aria-hidden="true">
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
      <button className="jogo-sair" type="button" onClick={onQuit} aria-label={t('game.quitAria')}>
        {t('game.quit')}
      </button>
      {mostrarDica && <p className="jogo-dica">{hint}</p>}
    </>
  );
}

export default memo(GameHud);
