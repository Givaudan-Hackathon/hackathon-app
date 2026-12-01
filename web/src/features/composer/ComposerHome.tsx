import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Check } from 'lucide-react';
import { HomeVisual } from './ComposerScene.tsx';

const chapters = [
  {
    label: 'Givaudan · Composer un arôme',
    title: 'Votre arôme se compose élément par élément.',
    text: 'Faites défiler : chaque élément rejoint le produit, comme à chaque étape du parcours.',
    at: 0,
  },
  {
    label: 'Le produit',
    title: 'Tout part de votre produit.',
    text: 'Yaourt, glace, boisson ou biscuit : vous choisissez d’abord la base à aromatiser.',
    at: 0.13,
  },
  {
    label: 'L’envie et les fruits',
    title: 'Une envie, des fruits.',
    text: 'Une ambiance ou un voyage oriente les fruits proposés. Ici : mangue et passion.',
    at: 0.31,
  },
  {
    label: 'Le goût et la nuance',
    title: 'Le profil se précise.',
    text: 'Un goût en plus, une mangue plutôt mûre ou acidulée, une texture, un niveau de sucre.',
    at: 0.51,
  },
  {
    label: 'L’arôme',
    title: 'L’arôme qui relie tout.',
    text: 'Découvrez les arômes qui se rapprochent de votre composition et préparez une demande d’échantillon.',
    at: 0.67,
  },
  {
    label: 'À vous',
    title: 'Composez le vôtre.',
    text: 'Composez votre produit, choisissez un arôme et décrivez votre projet.',
    at: 0.86,
  },
];

const recipe = [
  { label: 'Produit', value: 'Yaourt', at: 0.25 },
  { label: 'Fruits', value: 'Mangue, passion', at: 0.48 },
  { label: 'Goût', value: 'Vanille', at: 0.64 },
  { label: 'Arôme', value: 'Mangue Alphonso', at: 0.81 },
];

export function ComposerHome({ onStart }: { onStart(): void }) {
  const track = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const targetElement = element;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;

    function measure() {
      const bounds = targetElement.getBoundingClientRect();
      const distance = Math.max(1, bounds.height - window.innerHeight);
      return Math.max(0, Math.min(1, -bounds.top / distance));
    }

    let target = measure();
    let current = target;
    setProgress(current);

    function paint(time: number) {
      frame = 0;
      const elapsed = last ? Math.min(64, time - last) : 16.7;
      last = time;
      current += (target - current) * (1 - 0.82 ** (elapsed / 16.7));
      if (reduced.matches || Math.abs(target - current) < 0.0007) {
        current = target;
        last = 0;
      }
      setProgress(Math.round(current * 240) / 240);
      if (last) frame = requestAnimationFrame(paint);
    }

    function onScroll() {
      target = measure();
      if (!frame) frame = requestAnimationFrame(paint);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    reduced.addEventListener('change', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      reduced.removeEventListener('change', onScroll);
    };
  }, []);

  const chapter = chapters.findLastIndex((item) => progress >= item.at);

  return (
    <section
      ref={track}
      className="composer-home"
      aria-label="Composer un arôme"
    >
      <div className="composer-home-sticky">
        <HomeVisual progress={progress} className="composer-home-visual" />
        <div className="composer-home-copy">
          {chapters.map((item, index) => {
            const Heading = index === 0 ? 'h1' : 'h2';
            return (
              <div
                key={item.title}
                className="composer-home-chapter"
                data-active={index === chapter}
              >
                <p className="composer-home-kicker">{item.label}</p>
                <Heading>{item.title}</Heading>
                <p className="composer-home-text">{item.text}</p>
                {index === 0 && (
                  <div className="composer-home-actions">
                    <span className="composer-home-scroll" aria-hidden="true">
                      <ArrowDown size={16} /> Faire défiler
                    </span>
                    <button
                      className="composer-link"
                      type="button"
                      onClick={onStart}
                    >
                      Commencer directement
                    </button>
                  </div>
                )}
                {index === chapters.length - 1 && (
                  <div className="composer-home-actions">
                    <button
                      className="composer-primary"
                      type="button"
                      onClick={onStart}
                    >
                      Composer mon arôme{' '}
                      <ArrowRight size={19} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <aside
          className="composer-home-recipe"
          aria-label="Exemple de composition"
        >
          <h2>
            Votre composition <span>Exemple</span>
          </h2>
          <ol>
            {recipe.map((item) => (
              <li key={item.label} data-ready={progress >= item.at}>
                <span className="composer-home-check">
                  <Check size={15} aria-hidden="true" />
                </span>
                <span>
                  <small>{item.label}</small>
                  <strong>{item.value}</strong>
                </span>
              </li>
            ))}
          </ol>
          <progress
            value={progress}
            max={1}
            aria-label="Progression de l’exemple"
          />
        </aside>
      </div>
    </section>
  );
}
