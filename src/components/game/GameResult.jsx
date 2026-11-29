import { useEffect, useRef, useState } from 'react';
import { listTopScores, rankingConfigured, submitScore } from '../../services/gameScores';
import { useI18n } from '../../i18n/context';

const NOME_MIN = 2;
const NOME_MAX = 16;

/**
 * Tela de fim de partida: resultado, recorde local, envio ao ranking e top 10.
 *
 * `sessao` é a promessa do token aberto em /api/game-start. Se ela resolver em
 * `null` (rota fora do ar, sem GAME_SECRET), a partida não tem como ser
 * enviada e o formulário dá lugar a um aviso.
 */
export default function GameResult({ resultado, sessao, onAgain, onExit }) {
  const { t, localeTag } = useI18n();
  const tituloRef = useRef(null);
  const [token, setToken] = useState(undefined);
  const [nome, setNome] = useState('');
  const [envio, setEnvio] = useState('idle');
  const [erroNome, setErroNome] = useState('');
  const [ranking, setRanking] = useState({ estado: 'carregando', linhas: [] });

  const fmt = (n) => n.toLocaleString(localeTag);
  const precisao = resultado.disparos > 0
    ? Math.round((resultado.acertos.length / resultado.disparos) * 100)
    : 0;

  useEffect(() => {
    tituloRef.current?.focus();
  }, []);

  useEffect(() => {
    let ativo = true;
    Promise.resolve(sessao).then((valor) => { if (ativo) setToken(valor ?? null); });
    return () => { ativo = false; };
  }, [sessao]);

  useEffect(() => {
    if (!rankingConfigured) {
      setRanking({ estado: 'falhou', linhas: [] });
      return undefined;
    }
    const controller = new AbortController();
    listTopScores({ signal: controller.signal })
      .then((linhas) => setRanking({ estado: 'pronto', linhas: linhas ?? [] }))
      .catch(() => {
        if (!controller.signal.aborted) setRanking({ estado: 'falhou', linhas: [] });
      });
    return () => controller.abort();
  }, []);

  async function enviar(event) {
    event.preventDefault();
    if (envio === 'enviando' || envio === 'enviado') return;
    const apelido = nome.trim();
    if (apelido.length < NOME_MIN || apelido.length > NOME_MAX) {
      setErroNome(t('game.nameInvalid'));
      return;
    }
    setErroNome('');
    setEnvio('enviando');
    try {
      await submitScore({
        sessionToken: token,
        name: apelido,
        hits: resultado.acertos,
        bumps: resultado.esbarroes,
        shots: resultado.disparos,
      });
      setEnvio('enviado');
    } catch (erro) {
      setEnvio(erro?.message === 'SCORE_409' ? 'duplicada' : 'falhou');
    }
  }

  const podeEnviar = rankingConfigured && token;
  const mensagemEnvio = {
    enviado: t('game.sent'),
    falhou: t('game.failed'),
    duplicada: t('game.duplicate'),
  }[envio];

  return (
    <section className="jogo-resultado" aria-labelledby="jogo-resultado-titulo">
      <h2 id="jogo-resultado-titulo" ref={tituloRef} tabIndex={-1}>{t('game.resultTitle')}</h2>

      <p className="jogo-resultado-pontos">
        <strong>{fmt(resultado.pontos)}</strong>
        <span>{t('game.score')}</span>
      </p>
      {resultado.novoRecorde && resultado.pontos > 0 && (
        <p className="jogo-resultado-recorde">{t('game.newBest')}</p>
      )}

      <dl className="jogo-resultado-numeros">
        <div><dt>{t('game.hits')}</dt><dd>{resultado.acertos.length}</dd></div>
        <div><dt>{t('game.bumps')}</dt><dd>{resultado.esbarroes.length}</dd></div>
        <div><dt>{t('game.accuracy')}</dt><dd>{precisao}%</dd></div>
        <div><dt>{t('game.maxCombo')}</dt><dd>{resultado.maiorCombo}</dd></div>
        <div><dt>{t('game.best')}</dt><dd>{fmt(resultado.recorde)}</dd></div>
      </dl>

      {token === undefined && rankingConfigured && (
        <p className="jogo-resultado-aviso">{t('game.loading')}</p>
      )}
      {token !== undefined && !podeEnviar && (
        <p className="jogo-resultado-aviso">{t('game.offline')}</p>
      )}
      {podeEnviar && envio !== 'enviado' && envio !== 'duplicada' && (
        <form className="jogo-resultado-form" onSubmit={enviar} noValidate>
          <label htmlFor="jogo-apelido">{t('game.nameLabel')}</label>
          <div>
            <input
              id="jogo-apelido"
              type="text"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              maxLength={NOME_MAX}
              minLength={NOME_MIN}
              placeholder={t('game.namePlaceholder')}
              autoComplete="nickname"
              aria-invalid={Boolean(erroNome)}
              aria-describedby={erroNome ? 'jogo-apelido-erro' : undefined}
              disabled={envio === 'enviando'}
            />
            <button type="submit" disabled={envio === 'enviando'}>
              {envio === 'enviando' ? t('game.sending') : t('game.submit')}
            </button>
          </div>
          {erroNome && <p id="jogo-apelido-erro" className="jogo-resultado-erro">{erroNome}</p>}
        </form>
      )}
      {mensagemEnvio && (
        <p className={`jogo-resultado-aviso${envio === 'enviado' ? ' sucesso' : ''}`} role="status">
          {mensagemEnvio}
        </p>
      )}

      <div className="jogo-ranking">
        <h3>{t('game.rankingTitle')}</h3>
        {ranking.estado === 'carregando' && <p>{t('game.loading')}</p>}
        {ranking.estado === 'falhou' && <p>{t('game.rankingFailed')}</p>}
        {ranking.estado === 'pronto' && ranking.linhas.length === 0 && <p>{t('game.rankingEmpty')}</p>}
        {ranking.estado === 'pronto' && ranking.linhas.length > 0 && (
          <ol>
            {ranking.linhas.map((linha) => (
              <li key={linha.id}>
                <span className="jogo-ranking-nome">{linha.name}</span>
                <span className="jogo-ranking-pontos">{fmt(linha.score)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="jogo-resultado-acoes">
        <button type="button" onClick={onAgain}>{t('game.again')}</button>
        <button type="button" onClick={onExit}>{t('game.back')}</button>
      </div>
    </section>
  );
}
