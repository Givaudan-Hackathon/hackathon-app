import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Check, List } from 'lucide-react';
import type { ParcoursResponse } from '../../../../api/src/contracts/parcours.ts';
import { recommanderAromes } from '../../services/parcours-service.ts';
import { ComposerHome } from './ComposerHome.tsx';
import { ComposerOutcome } from './ComposerOutcome.tsx';
import { ComposerScene } from './ComposerScene.tsx';
import { ComposerSteps } from './ComposerSteps.tsx';
import {
  buildDescription,
  effectiveFruits,
  tasteTerms,
  productLabel,
} from './catalog.ts';
import type {
  ComposerDraft,
  ComposerProject,
  ComposerStep,
  CompositionStep,
} from './composer-types.ts';
import { compositionTheme } from './composer-theme.ts';
import './composer.css';

const emptyDraft: ComposerDraft = {
  product: '',
  envie: null,
  fruits: [],
  tastes: '',
  q1: null,
  q2: null,
  sugar: null,
  desc: '',
};

const emptyProject: ComposerProject = { stage: '', volume: '', budget: '' };

const phases = [
  'Composer',
  'Choisir',
  'Votre projet',
  'Demander un échantillon',
];
const screenOrder: readonly ComposerStep[] = [
  'accueil',
  'produit',
  'envie',
  'gout',
  'nuance',
  'precisions',
  'recap',
  'chargement',
  'choisir',
  'ajuster',
  'sans-resultat',
  'projet',
  'coordonnees',
  'confirmation',
];
const outcomeSteps = screenOrder.slice(screenOrder.indexOf('choisir'));

const screenLabels: Readonly<Record<ComposerStep, string>> = {
  accueil: 'Accueil · La recette se compose au défilement',
  produit: 'Composer · Le produit',
  envie: 'Composer · L’envie',
  gout: 'Composer · Le goût',
  nuance: 'Composer · La nuance de la mangue',
  precisions: 'Composer · Les précisions',
  recap: 'Composer · Le récapitulatif',
  chargement: 'Recherche des arômes',
  choisir: 'Choisir · Les arômes',
  ajuster: 'Aucun ne me convient',
  'sans-resultat': 'Pas d’arôme assez proche',
  projet: 'Demande · Votre projet',
  coordonnees: 'Demande · Vos coordonnées',
  confirmation: 'Demande simulée',
};

function compositionSteps(draft: ComposerDraft): CompositionStep[] {
  return [
    'produit',
    'envie',
    'gout',
    ...(draft.fruits.includes('mangue') ? (['nuance'] as const) : []),
    'precisions',
    'recap',
  ];
}

function updateDraft(
  current: ComposerDraft,
  patch: Partial<ComposerDraft>,
): ComposerDraft {
  const next = { ...current, ...patch };
  if (!next.fruits.includes('mangue')) next.q1 = null;
  if (next.product !== 'yaourt') next.q2 = null;
  const before = { ...current, desc: '' };
  const after = { ...next, desc: '' };
  if (
    patch.desc === undefined &&
    JSON.stringify(before) !== JSON.stringify(after)
  ) {
    next.desc = '';
  }
  return next;
}

function phaseFor(step: ComposerStep) {
  switch (step) {
    case 'choisir':
    case 'ajuster':
    case 'sans-resultat':
      return 1;
    case 'projet':
      return 2;
    case 'coordonnees':
    case 'confirmation':
      return 3;
    default:
      return 0;
  }
}

export function ComposerApp() {
  const [step, setStep] = useState<ComposerStep>(() =>
    window.location.hash === '#produit' ? 'produit' : 'accueil',
  );
  const [draft, setDraft] = useState(emptyDraft);
  const [projectChoices, setProjectChoices] = useState(emptyProject);
  const projectReady = Object.values(projectChoices).every(Boolean);
  const [response, setResponse] = useState<ParcoursResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expert, setExpert] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mainElement = useRef<HTMLElement>(null);
  const screensMenu = useRef<HTMLDetailsElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const searchFrom = useRef<'recap' | 'ajuster'>('recap');
  const [scrolled, setScrolled] = useState(false);
  const [direction, setDirection] = useState(1);
  const phase = step === 'accueil' ? -1 : phaseFor(step);
  const itinerary = compositionSteps(draft);
  const question = itinerary.findIndex((screen) => screen === step);
  const detail =
    question === -1
      ? step === 'coordonnees'
        ? 'Vos coordonnées'
        : null
      : step === 'recap'
        ? 'Récapitulatif'
        : 'Question ' + (question + 1) + ' sur ' + (itinerary.length - 1);
  const progress =
    question >= 0
      ? (question + 1) / itinerary.length
      : step === 'coordonnees'
        ? 0.5
        : 1;
  const isScene = question >= 0 || step === 'chargement';
  const theme = compositionTheme(draft, step);

  useEffect(() => {
    const trackScroll = () => setScrolled(window.scrollY > 8);
    trackScroll();
    window.addEventListener('scroll', trackScroll, { passive: true });
    return () => window.removeEventListener('scroll', trackScroll);
  }, []);

  useEffect(() => {
    return () => activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (step === 'accueil') return;
    const heading = mainElement.current?.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    function restoreStep() {
      activeRequest.current?.abort();
      activeRequest.current = null;
      const hash = window.location.hash.slice(1);
      const wizard = compositionSteps(draft);
      const composition = wizard.find((screen) => hash === screen);
      const result = outcomeSteps.find((screen) => hash === screen);
      const hasTaste = draft.fruits.length > 0 || Boolean(draft.tastes.trim());
      if (!hash || hash === 'accueil') {
        setStep('accueil');
      } else if (
        composition === 'produit' ||
        (composition &&
          draft.product &&
          (composition === 'envie' || composition === 'gout' || hasTaste))
      ) {
        setStep(composition);
      } else if (result === 'choisir' && response) {
        setExpert(false);
        setStep(response.sans_resultat ? 'sans-resultat' : result);
      } else if (
        (result === 'ajuster' && response && !response.sans_resultat) ||
        (result === 'sans-resultat' && response?.sans_resultat) ||
        (result === 'projet' && (expert || selectedId))
      ) {
        setStep(result);
      } else if (result === 'coordonnees' && (expert || selectedId)) {
        const target = projectReady ? 'coordonnees' : 'projet';
        window.history.replaceState(null, '', '#' + target);
        setStep(target);
      } else {
        const fallback = draft.product ? 'produit' : 'accueil';
        window.history.replaceState(null, '', '#' + fallback);
        setStep(fallback);
      }
      setError(null);
    }
    window.addEventListener('popstate', restoreStep);
    return () => window.removeEventListener('popstate', restoreStep);
  }, [draft, response, selectedId, expert, projectReady]);

  function navigate(target: ComposerStep) {
    setDirection(
      screenOrder.indexOf(target) < screenOrder.indexOf(step) ? -1 : 1,
    );
    if (window.location.hash !== '#' + target) {
      window.history.pushState(null, '', '#' + target);
    }
    setStep(target);
    setError(null);
  }

  function goTo(target: ComposerStep) {
    if (target === 'choisir') setExpert(false);
    if (target === 'recap' && !draft.desc) {
      setDraft({ ...draft, desc: buildDescription(draft) });
    }
    navigate(target);
  }

  function invalidateResults() {
    setResponse(null);
    setSelectedId(null);
    setProjectChoices(emptyProject);
    setExpert(false);
  }

  function patchDraft(patch: Partial<ComposerDraft>) {
    const next = updateDraft(draft, patch);
    if (JSON.stringify(next) !== JSON.stringify(draft)) {
      invalidateResults();
      setDraft(next);
    }
    return next;
  }

  function goNext(patch: Partial<ComposerDraft> = {}) {
    const next = patchDraft(patch);
    const screens = compositionSteps(next);
    const target = screens[screens.findIndex((screen) => screen === step) + 1];
    if (!target) return;
    if (target === 'recap' && !next.desc) {
      setDraft({ ...next, desc: buildDescription(next) });
    }
    navigate(target);
  }

  function goBack() {
    const previous =
      itinerary[itinerary.findIndex((screen) => screen === step) - 1];
    goTo(previous ?? 'accueil');
  }

  function stopSearch(target: ComposerStep) {
    activeRequest.current?.abort();
    activeRequest.current = null;
    navigate(target);
  }

  async function search(from: 'recap' | 'ajuster', extra = '') {
    if (activeRequest.current) return;
    const controller = new AbortController();
    const desc = [draft.desc.trim(), extra.trim()].filter(Boolean).join(' ');
    activeRequest.current = controller;
    searchFrom.current = from;
    setError(null);
    setStep('chargement');

    try {
      const result = await recommanderAromes(
        {
          product: draft.product,
          fruits: draft.fruits,
          tastes: draft.tastes.trim() || null,
          q1: draft.q1,
          q2: draft.q2,
          sugar: draft.sugar,
          desc: desc || null,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResponse(result);
      setSelectedId(null);
      setExpert(false);
      if (extra.trim()) setDraft({ ...draft, desc });
      navigate(result.sans_resultat ? 'sans-resultat' : 'choisir');
    } catch (issue) {
      if (controller.signal.aborted) return;
      setStep(from);
      setError(
        issue instanceof Error
          ? issue.message
          : 'La recherche est momentanément indisponible.',
      );
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  const sceneFruits = [
    ...effectiveFruits(draft.fruits, draft.q1),
    ...tasteTerms(draft.tastes),
  ];
  const visual = {
    product: draft.product,
    fruits: [...new Set(sceneFruits)],
    q1: draft.q1,
    q2: draft.q2,
    sugar: draft.sugar,
    envie: draft.envie,
    step,
  };

  function restart() {
    invalidateResults();
    setDraft(emptyDraft);
    stopSearch('accueil');
  }

  const onCompositionStep = itinerary.find((screen) => screen === step);
  const onOutcomeStep =
    step === 'chargement' && searchFrom.current === 'ajuster'
      ? 'ajuster'
      : step === 'choisir' ||
          step === 'ajuster' ||
          step === 'sans-resultat' ||
          step === 'projet' ||
          step === 'coordonnees' ||
          step === 'confirmation'
        ? step
        : null;

  const selectedNote = expert
    ? undefined
    : response?.aromes.find((arome) => arome.id === selectedId)?.aromes[0];
  const outcomeSceneWord =
    selectedNote && (step === 'projet' || step === 'confirmation')
      ? selectedNote.replace(/^./u, (initial) =>
          initial.toLocaleUpperCase('fr'),
        )
      : theme.word;

  const hasTaste = draft.fruits.length > 0 || Boolean(draft.tastes.trim());
  const availableScreens = screenOrder.filter((screen) => {
    switch (screen) {
      case 'accueil':
      case 'produit':
        return true;
      case 'envie':
      case 'gout':
        return Boolean(draft.product);
      case 'nuance':
        return draft.fruits.includes('mangue');
      case 'precisions':
      case 'recap':
        return Boolean(draft.product) && hasTaste;
      case 'choisir':
      case 'ajuster':
        return Boolean(response && !response.sans_resultat);
      case 'sans-resultat':
        return Boolean(response?.sans_resultat);
      case 'projet':
        return Boolean(expert || selectedId);
      case 'coordonnees':
        return projectReady && Boolean(expert || selectedId);
      case 'confirmation':
        return step === 'confirmation';
      default:
        return false;
    }
  });

  return (
    <div
      className="composer"
      data-screen={step}
      data-scene={isScene}
      data-scrolled={scrolled}
      style={
        {
          '--composer-hue': theme.hue,
          '--composer-direction': direction,
        } as CSSProperties
      }
    >
      <a
        className="composer-skip"
        href="#composer-main"
        onClick={(event) => {
          event.preventDefault();
          mainElement.current?.focus();
        }}
      >
        Aller au contenu
      </a>
      <header className="composer-header">
        <div className="composer-wrap composer-header-inner">
          <button
            type="button"
            onClick={() => stopSearch('accueil')}
            className="composer-brand"
            aria-label="Givaudan, retour à l’accueil"
          >
            <span aria-hidden="true" />
            Givaudan
          </button>
          <nav aria-label="Étapes du parcours" className="composer-progress">
            <p className="composer-progress-label">
              <strong>{phases[phase] ?? '4 étapes'}</strong>
              {detail ? ' · ' + detail : ''}
            </p>
            <ol>
              {phases.map((label, index) => {
                const complete = index < phase;
                const current = index === phase;
                const fill = complete ? 1 : current ? progress : 0;
                return (
                  <li
                    key={label}
                    aria-current={current ? 'step' : undefined}
                    aria-label={
                      'Étape ' +
                      (index + 1) +
                      ' sur 4 · ' +
                      label +
                      (current && detail ? ' · ' + detail : '')
                    }
                    data-done={complete}
                  >
                    <span className="composer-progress-step" aria-hidden="true">
                      <small>
                        {complete ? <Check size={12} /> : index + 1}
                      </small>
                      {label}
                      {current && detail && (
                        <span className="composer-progress-detail">
                          {' '}
                          · {detail}
                        </span>
                      )}
                    </span>
                    <i
                      aria-hidden="true"
                      style={
                        { '--composer-progress-fill': fill } as CSSProperties
                      }
                    />
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </header>

      <main id="composer-main" ref={mainElement} tabIndex={-1}>
        {step === 'accueil' && (
          <ComposerHome onStart={() => navigate('produit')} />
        )}
        {onCompositionStep && (
          <ComposerSteps
            step={onCompositionStep}
            draft={draft}
            onPatch={patchDraft}
            onNext={goNext}
            onBack={goBack}
            onSubmit={() => void search('recap')}
            scene={
              <ComposerScene
                {...visual}
                word={theme.word}
                mode={step === 'recap' ? 'recap' : 'compose'}
              />
            }
            error={error}
          />
        )}
        {step === 'chargement' && (
          <section className="composer-wrap composer-loading" aria-busy="true">
            <h1 className="composer-title" role="status">
              Nous cherchons les arômes qui ressemblent à votre{' '}
              {productLabel(draft.product).toLocaleLowerCase('fr')}…
            </h1>
            <ComposerScene {...visual} word={theme.word} mode="loading" />
            <button
              type="button"
              className="composer-back"
              onClick={() => stopSearch(searchFrom.current)}
            >
              <ArrowLeft size={18} aria-hidden="true" /> Revenir à mon projet
            </button>
          </section>
        )}
        {onOutcomeStep && (
          <div hidden={step === 'chargement'}>
            <ComposerOutcome
              step={onOutcomeStep}
              draft={draft}
              response={response}
              selectedId={selectedId}
              projectChoices={projectChoices}
              onProjectChoice={(key, value) =>
                setProjectChoices((choices) => ({ ...choices, [key]: value }))
              }
              onSelect={(id) => {
                setSelectedId(id);
                setExpert(false);
              }}
              expert={expert}
              onExpert={() => {
                setExpert(true);
                navigate('projet');
              }}
              onNavigate={goTo}
              onAdjust={(description) => void search('ajuster', description)}
              onRestart={restart}
              composition={
                <ComposerScene
                  {...visual}
                  word={outcomeSceneWord}
                  mode={
                    step === 'projet' || step === 'confirmation'
                      ? 'compose'
                      : 'summary'
                  }
                />
              }
              error={error}
            />
          </div>
        )}
      </main>
      <footer className="composer-footer">
        <div className="composer-wrap composer-footer-inner">
          <div className="composer-footer-meta">
            <span>
              Prototype étudiant · Givaudan AI Challenge, Défi 02 · HETIC
            </span>
            <span>
              Repères marché : Open Food Facts (ODbL) · Visuels générés avec
              Gemini
            </span>
          </div>
          <details
            ref={screensMenu}
            className="composer-screen-menu"
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !screensMenu.current?.open) return;
              screensMenu.current.open = false;
              screensMenu.current.querySelector('summary')?.focus();
            }}
          >
            <summary>
              <List size={16} aria-hidden="true" /> Écrans du prototype
            </summary>
            <div className="composer-screen-menu-panel">
              <h2>Aller à un écran disponible</h2>
              <ol>
                {availableScreens.map((target, index) => (
                  <li key={target}>
                    <button
                      type="button"
                      aria-current={target === step ? 'step' : undefined}
                      onClick={() => {
                        if (screensMenu.current)
                          screensMenu.current.open = false;
                        if (target === step) {
                          mainElement.current?.focus();
                        } else {
                          activeRequest.current?.abort();
                          activeRequest.current = null;
                          goTo(target);
                        }
                      }}
                    >
                      <span aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {screenLabels[target]}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </details>
        </div>
      </footer>
    </div>
  );
}
