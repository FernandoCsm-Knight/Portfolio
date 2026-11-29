import { useState } from 'react';
import { FaCheck, FaTimes, FaTrash } from 'react-icons/fa';
import { deleteScore, listScoresForModeration, moderateScore } from '../../services/gameScores';
import { useAdminList } from '../../hooks/useAdminList';
import { formatAdminDate } from '../../utils/adminDate';

const FILTERS = [
  { value: 'pending', label: 'Pendentes' },
  { value: 'approved', label: 'Aprovadas' },
  { value: 'rejected', label: 'Rejeitadas' },
];

/** Fila de moderação do ranking do minigame — mesmo fluxo das avaliações. */
export default function ScoresPanel() {
  const [filter, setFilter] = useState('pending');
  const [processingId, setProcessingId] = useState(null);
  const {
    items: scores, setItems: setScores, loading, message, setMessage,
  } = useAdminList(listScoresForModeration, filter, 'Não foi possível carregar as pontuações.');

  async function run(id, action, successMessage) {
    setProcessingId(id);
    setMessage('');
    try {
      await action();
      setScores((current) => current.filter((score) => score.id !== id));
      setMessage(successMessage);
    } catch {
      setMessage('Não foi possível atualizar a pontuação.');
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <>
      <nav className="admin-filters" aria-label="Filtrar pontuações">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={filter === item.value ? 'active' : ''}
            onClick={() => setFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {message && <p className="admin-status" role="status">{message}</p>}
      {loading && <p className="admin-empty">Carregando pontuações…</p>}
      {!loading && scores.length === 0 && (
        <p className="admin-empty">Nenhuma pontuação nesta fila.</p>
      )}

      <div className="admin-comments">
        {scores.map((score) => {
          const precisao = score.shots > 0 ? Math.round((score.hits / score.shots) * 100) : 0;
          return (
            <article className="admin-comment glass-card" key={score.id}>
              <header>
                <div>
                  <strong>{score.name}</strong>
                  <time dateTime={score.created_at}>
                    {formatAdminDate(new Date(score.created_at))}
                  </time>
                </div>
                <span>{score.score.toLocaleString('pt-BR')} pts</span>
              </header>
              <p>
                {score.hits} acertos em {score.shots} disparos ({precisao}%)
                {' · '}{score.bumps ?? 0} esbarrões · maior combo {score.max_combo}
              </p>
              <footer>
                {filter !== 'rejected' && (
                  <button
                    className="reject"
                    type="button"
                    disabled={processingId === score.id}
                    onClick={() => run(score.id, () => moderateScore(score.id, 'rejected'), 'Pontuação rejeitada.')}
                  >
                    <FaTimes aria-hidden="true" /> Rejeitar
                  </button>
                )}
                {filter === 'pending' && (
                  <button
                    className="approve"
                    type="button"
                    disabled={processingId === score.id}
                    onClick={() => run(score.id, () => moderateScore(score.id, 'approved'), 'Pontuação aprovada.')}
                  >
                    <FaCheck aria-hidden="true" /> Aprovar
                  </button>
                )}
                {filter === 'rejected' && (
                  <button
                    className="reject"
                    type="button"
                    disabled={processingId === score.id}
                    onClick={() => run(score.id, () => deleteScore(score.id), 'Pontuação apagada.')}
                  >
                    <FaTrash aria-hidden="true" /> Apagar
                  </button>
                )}
              </footer>
            </article>
          );
        })}
      </div>
    </>
  );
}
