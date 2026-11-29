import { lazy, Suspense, useCallback, useState } from 'react';
import DiveHud from './DiveHud';
import Footer from './Footer';
import OceanCanvas from './OceanCanvas';
import About from './sections/About';
import Comments from './sections/Comments';
import Hero from './sections/Hero';
import { useOceanScene } from '../hooks/useOceanScene';

/* Só baixado quando alguém aperta "Jogar": a maioria das visitas nunca joga. */
const GameMode = lazy(() => import('./game/GameMode'));

/* A home é um componente próprio (e não um ramo condicional dentro de App)
   porque a cena WebGL vive num useEffect: montar/desmontar este componente é o
   que dispara a criação e o dispose do renderer. Com a navegação para
   /projects passando a ser client-side, deixar o hook em App faria a cena
   sobreviver à saída da rota — presa a um <canvas> já removido do DOM. */
export default function HomePage({ onReady }) {
  const { canvasRef, fundoRef, hud, cenaIndisponivel } = useOceanScene(onReady);
  const [jogoAberto, setJogoAberto] = useState(false);
  const abrirJogo = useCallback(() => setJogoAberto(true), []);
  const fecharJogo = useCallback(() => setJogoAberto(false), []);

  return (
    <>
      {!cenaIndisponivel && <OceanCanvas canvasRef={canvasRef} fundoRef={fundoRef} />}

      {!cenaIndisponivel && <DiveHud depthMeters={hud.depthMeters} />}

      <main className="ocean-scroll-track">
        {/* Sem a cena 3D não há criaturas para acertar: o botão nem aparece. */}
        <Hero onPlay={cenaIndisponivel ? undefined : abrirJogo} />
        <About />
        <Comments />
      </main>

      <Footer />

      {jogoAberto && (
        <Suspense fallback={null}>
          <GameMode onExit={fecharJogo} />
        </Suspense>
      )}
    </>
  );
}
