import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { HomeVisual } from './ComposerScene.tsx';
import './composer-home.css';

const chapters = [
  {
    label: 'Givaudan · Composer un arôme',
    title: 'Votre arôme se compose élément par élément.',
    text: 'Faites défiler : chaque élément rejoint le produit, comme à chaque étape du parcours.',
    from: -1,
    to: 0.085,
  },
  {
    label: 'Le produit',
    title: 'Tout part de votre produit.',
    text: 'Yaourt, glace, boisson ou biscuit : vous choisissez d’abord la base à aromatiser.',
    from: 0.115,
    to: 0.275,
  },
  {
    label: 'L’envie et les fruits',
    title: 'Une envie, des fruits.',
    text: 'Une ambiance ou un voyage oriente les fruits proposés. Ici : mangue et passion.',
    from: 0.31,
    to: 0.475,
  },
  {
    label: 'Le goût et la nuance',
    title: 'Le profil se précise.',
    text: 'Un goût en plus, une mangue plutôt mûre ou acidulée, une texture, un niveau de sucre.',
    from: 0.51,
    to: 0.635,
  },
  {
    label: 'L’arôme',
    title: 'L’arôme qui relie tout.',
    text: 'Découvrez les arômes qui se rapprochent de votre composition et préparez une demande d’échantillon.',
    from: 0.67,
    to: 0.82,
  },
  {
    label: 'À vous',
    title: 'Composez le vôtre.',
    text: 'Composez votre produit, choisissez un arôme et décrivez votre projet.',
    from: 0.865,
    to: 2,
  },
];

const recipe = [
  { label: 'Produit', value: 'Yaourt', at: 0.25 },
  { label: 'Fruits', value: 'Mangue, passion', at: 0.48 },
  { label: 'Goût', value: 'Vanille', at: 0.64 },
  { label: 'Arôme', value: 'Mangue Alphonso', at: 0.81 },
];

function chapterOpacity(progress: number, from: number, to: number) {
  const edge = 0.03;
  if (progress <= from - edge || progress >= to + edge) return 0;
  if (progress < from) return (progress - from + edge) / edge;
  if (progress > to) return (to + edge - progress) / edge;
  return 1;
}

export function ComposerHome({ onStart }: { onStart(): void }) {
  const track = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [still, setStill] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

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
      current += (target - current) * (1 - 0.86 ** (elapsed / 16.7));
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
    function changeMotion() {
      setStill(reduced.matches);
      onScroll();
    }

    reduced.addEventListener('change', changeMotion);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      reduced.removeEventListener('change', changeMotion);
    };
  }, []);

  return (
    <section
      className={'view composer-home home-view' + (still ? ' is-static' : '')}
      aria-label="Composer un arôme"
    >
      <div className="home-track" ref={track}>
        <div className="composer-home-sticky home-sticky">
          <HomeVisual progress={progress} />
          <div className="home-copy">
            {chapters.map((item, index) => {
              const first = index === 0;
              const last = index === chapters.length - 1;
              const Heading = first ? 'h1' : 'h2';
              const opacity = still
                ? 1
                : chapterOpacity(progress, item.from, item.to);
              const active = opacity > 0.5;
              const direction = progress < item.from ? 1 : -1;
              const classes = [
                'home-beat',
                first ? 'home-hero' : '',
                last ? 'home-end' : '',
                active ? 'is-on' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <div
                  key={item.title}
                  className={classes}
                  aria-hidden={!active}
                  inert={!active}
                  style={{
                    opacity,
                    transform:
                      opacity < 1
                        ? 'translateY(' + direction * (1 - opacity) * 18 + 'px)'
                        : undefined,
                  }}
                >
                  <p className="home-kicker">{item.label}</p>
                  <Heading className="home-title">{item.title}</Heading>
                  <p className="home-text">{item.text}</p>
                  {first && (
                    <div className="home-actions">
                      <span className="home-cue" aria-hidden="true">
                        <i />
                        Faire défiler
                      </span>
                      <button
                        className="composer-link home-skip"
                        type="button"
                        onClick={onStart}
                      >
                        Commencer directement
                      </button>
                    </div>
                  )}
                  {last && (
                    <div className="home-actions">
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
          <aside className="home-recipe" aria-label="Exemple de composition">
            <h2 className="home-recipe-title">
              <span className="t">Votre composition</span>{' '}
              <span className="tag">Exemple</span>
            </h2>
            <ol>
              {recipe.map((item) => (
                <li
                  key={item.label}
                  className={still || progress >= item.at ? 'is-in' : undefined}
                >
                  <span className="chk" aria-hidden="true">
                    <Check size={15} />
                  </span>
                  <span>
                    <span className="k">{item.label}</span>
                    <span className="v">{item.value}</span>
                  </span>
                </li>
              ))}
            </ol>
            <span
              className="home-meter"
              aria-hidden="true"
              style={{ '--p': progress } as CSSProperties}
            >
              <i />
            </span>
          </aside>
        </div>
      </div>
    </section>
  );
}
