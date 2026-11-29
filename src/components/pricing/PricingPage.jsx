import { useEffect, useMemo, useState } from 'react';
import { FaPaperPlane, FaRegClock } from 'react-icons/fa';
import { detectCountry } from '../../services/geo';
import {
  formatAmount,
  formatAmountParts,
  listRatesForCountry,
  localizeRate,
  pricingConfigured,
  selectMarketRates,
} from '../../services/pricing';
import { useI18n } from '../../i18n/context';
import { FANNAR_URL } from '../../data/seo';

function nomeDoPais(codigo, localeTag) {
  try {
    return new Intl.DisplayNames([localeTag], { type: 'region' }).of(codigo) || codigo;
  } catch {
    /* Navegador sem Intl.DisplayNames: o código de duas letras já identifica o
       mercado, e a linha continua fazendo sentido. */
    return codigo;
  }
}

export default function PricingPage({ onReady }) {
  const { t, locale, localeTag } = useI18n();
  const [linhas, setLinhas] = useState([]);
  const [pais, setPais] = useState(null);
  const [carregando, setCarregando] = useState(pricingConfigured);
  const [erro, setErro] = useState(false);

  /* A tela de carregamento sai no primeiro quadro, como nas outras rotas: quem
     espera a tabela é a própria página, com um estado de carregamento interno.
     Prender o loader ao Supabase deixaria a rota refém de uma consulta lenta. */
  useEffect(() => {
    const frame = requestAnimationFrame(() => onReady?.());
    return () => cancelAnimationFrame(frame);
  }, [onReady]);

  /* Busca só uma vez: a tradução acontece na renderização, então trocar de
     idioma não precisa reconsultar o banco. */
  useEffect(() => {
    if (!pricingConfigured) return undefined;

    const controller = new AbortController();
    let ativo = true;

    (async () => {
      try {
        const country = await detectCountry({ signal: controller.signal });
        const rows = await listRatesForCountry(country, { signal: controller.signal });
        if (!ativo) return;
        setPais(country);
        setLinhas(selectMarketRates(rows, country));
      } catch (erroConsulta) {
        if (!ativo || erroConsulta?.name === 'AbortError') return;
        setErro(true);
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => { ativo = false; controller.abort(); };
  }, []);

  const tarifas = useMemo(
    () => linhas.map((row) => localizeRate(row, locale)),
    [linhas, locale],
  );

  /* A régua de cada cartão marca o valor em relação ao maior da tabela: dá a
     escala entre as modalidades sem precisar ler os números. */
  const maiorValor = Math.max(0, ...tarifas.map((tarifa) => tarifa.amount));

  /* Se a linha exibida nomeia o país do visitante, a tabela é do mercado dele;
     caso contrário caiu no curinga e o rótulo precisa dizer isso. */
  const mercadoLocal = Boolean(pais) && linhas.some((row) => row.markets?.includes(pais));
  const rotuloMercado = mercadoLocal
    ? t('pricing.marketLocal', { country: nomeDoPais(pais, localeTag) })
    : t('pricing.marketDefault');

  return (
    <>
      <div id="fundo" className="fundo-caderno" />
      <div id="vinheta" />
      <div className="sobre-overlay contato-overlay" aria-hidden="true" />

      <main className="precos-page">
        {/* Anéis de sonar atrás da tabela: o mesmo instrumento do menu do site. */}
        <div className="precos-sonar" aria-hidden="true" />

        <header className="precos-cabecalho">
          <h1>{t('pricing.title')}</h1>
          {tarifas.length > 0 && (
            <p className="precos-mercado">
              <FaRegClock aria-hidden="true" />
              {rotuloMercado}
            </p>
          )}
        </header>

        {!pricingConfigured && (
          <p className="precos-aviso" role="status">{t('pricing.unavailable')}</p>
        )}
        {pricingConfigured && carregando && (
          <p className="precos-aviso" role="status">{t('pricing.loading')}</p>
        )}
        {pricingConfigured && !carregando && erro && (
          <p className="precos-aviso" role="status">{t('pricing.failed')}</p>
        )}
        {pricingConfigured && !carregando && !erro && tarifas.length === 0 && (
          <p className="precos-aviso" role="status">{t('pricing.empty')}</p>
        )}

        {tarifas.length > 0 && (
          <ul className="precos-lista">
            {tarifas.map((tarifa, indice) => {
              const { simbolo, numero, simboloAntes } = formatAmountParts(
                tarifa.amount, tarifa.currency, localeTag,
              );
              const marca = maiorValor > 0 ? Math.max(6, (tarifa.amount / maiorValor) * 100) : 0;
              return (
                <li
                  key={tarifa.id}
                  className={`preco-card glass-card${tarifa.featured ? ' destaque' : ''}`}
                >
                  <span className="preco-numero" aria-hidden="true">
                    {String(indice + 1).padStart(2, '0')}
                  </span>
                  <h2>{tarifa.title}</h2>
                  <p className="preco-valor">
                    <span className="sr-only">
                      {formatAmount(tarifa.amount, tarifa.currency, localeTag)} {t('pricing.perHour')}
                    </span>
                    <strong aria-hidden="true">
                      {simboloAntes && <span className="preco-moeda">{simbolo}</span>}
                      {numero}
                      {!simboloAntes && <span className="preco-moeda">{simbolo}</span>}
                    </strong>
                    <span className="preco-unidade" aria-hidden="true">{t('pricing.perHour')}</span>
                  </p>
                  <div className="preco-regua" aria-hidden="true">
                    <i style={{ '--marca': `${marca}%` }} />
                  </div>
                  <p className="preco-descricao">{tarifa.description}</p>
                </li>
              );
            })}
          </ul>
        )}

        <footer className="precos-rodape">
          <p className="precos-nota">{t('pricing.note')}</p>
          <a className="contato-chamada" href="/contact">
            <FaPaperPlane aria-hidden="true" />
            <span>{t('contact.action')}</span>
          </a>
          {/* Os pacotes de escopo fechado moram no subdomínio; esta tabela é
              só a da contratação por hora. */}
          <a className="precos-fannar" href={FANNAR_URL}>{t('pricing.fannar')} →</a>
        </footer>
      </main>
    </>
  );
}
