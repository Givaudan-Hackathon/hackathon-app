import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type { ParcoursResponse } from '../../../../api/src/contracts/parcours.ts';
import { recommanderAromes } from '../../services/parcours-service.ts';
import { ComposerHome } from './ComposerHome.tsx';
import { ComposerOutcome } from './ComposerOutcome.tsx';
import { ComposerScene } from './ComposerScene.tsx';
import { ComposerSteps } from './ComposerSteps.tsx';
import { effectiveFruits, tasteTerms, productLabel } from './catalog.ts';
import type {
  ComposerDraft,
  ComposerProject,
  ComposerStep,
  CompositionStep,
  RecapField,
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

const editScreens: Record<RecapField, CompositionStep> = {
  produit: 'produit',
  envie: 'envie',
  gout: 'gout',
  nuance: 'nuance',
  texture: 'precisions',
  sucre: 'precisions',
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
  const [savedDraft, setDraft] = useState(emptyDraft);
  const [edit, setEdit] = useState<{
    field: RecapField;
    draft: ComposerDraft;
    source: 'recap' | 'choisir';
  } | null>(null);
  const draft = edit?.draft ?? savedDraft;
  const editingField = edit?.field;
  const [adjustment, setAdjustment] = useState('');
  const [projectChoices, setProjectChoices] = useState(emptyProject);
  const projectReady = Object.values(projectChoices).every(Boolean);
  const [response, setResponse] = useState<ParcoursResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expert, setExpert] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mainElement = useRef<HTMLElement>(null);
  const returnFocus = useRef<RecapField | null>(null);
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

    if (step === 'recap' && returnFocus.current) {
      const field = returnFocus.current;
      returnFocus.current = null;
      const button = mainElement.current?.querySelector<HTMLButtonElement>(
        `[data-recap-field="${field}"]`,
      );
      if (button) {
        button.focus();
        return;
      }
    }

    if (editingField === 'texture' || editingField === 'sucre') {
      mainElement.current
        ?.querySelector<HTMLElement>(`[data-edit-field="${editingField}"]`)
        ?.focus();
      return;
    }

    const heading = mainElement.current?.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [step, editingField]);

  useEffect(() => {
    function restoreStep() {
      setEdit(null);
      activeRequest.current?.abort();
      activeRequest.current = null;
      const hash = window.location.hash.slice(1);
      const wizard = compositionSteps(savedDraft);
      const composition = wizard.find((screen) => hash === screen);
      const result = outcomeSteps.find((screen) => hash === screen);
      const hasTaste =
        savedDraft.fruits.length > 0 || Boolean(savedDraft.tastes.trim());
      if (!hash || hash === 'accueil') {
        setStep('accueil');
      } else if (
        composition === 'produit' ||
        (composition &&
          savedDraft.product &&
          (composition === 'envie' || composition === 'gout' || hasTaste))
      ) {
        setStep(composition);
      } else if (result === 'choisir' && response) {
        setExpert(false);
        setStep(response.sans_resultat ? 'sans-resultat' : result);
      } else if (
        (result === 'ajuster' && response && !response.sans_resultat) ||
        (result === 'sans-resultat' && response?.sans_resultat) ||
        (result === 'projet' && (expert || selectedId)) ||
        (result === 'confirmation' && confirmed)
      ) {
        setStep(result);
      } else if (result === 'coordonnees' && (expert || selectedId)) {
        const target = projectReady ? 'coordonnees' : 'projet';
        window.history.replaceState(null, '', '#' + target);
        setStep(target);
      } else {
        const fallback = hasTaste
          ? 'recap'
          : savedDraft.product
            ? 'produit'
            : 'accueil';
        window.history.replaceState(null, '', '#' + fallback);
        setStep(fallback);
      }
      setError(null);
    }
    window.addEventListener('popstate', restoreStep);
    return () => window.removeEventListener('popstate', restoreStep);
  }, [savedDraft, response, selectedId, expert, projectReady, confirmed]);

  function navigate(target: ComposerStep, replace = false) {
    setDirection(
      screenOrder.indexOf(target) < screenOrder.indexOf(step) ? -1 : 1,
    );
    if (window.location.hash !== '#' + target) {
      if (replace) window.history.replaceState(null, '', '#' + target);
      else window.history.pushState(null, '', '#' + target);
    }
    setStep(target);
    setError(null);
  }

  function goTo(target: ComposerStep) {
    if (target === 'choisir' && expert) {
      setExpert(false);
      setConfirmed(false);
    }
    if (target === 'confirmation') setConfirmed(true);
    navigate(target);
  }

  function invalidateResults() {
    setResponse(null);
    setSelectedId(null);
    setProjectChoices(emptyProject);
    setExpert(false);
    setConfirmed(false);
    setAdjustment('');
  }

  function commitDraft(next: ComposerDraft) {
    if (JSON.stringify(next) === JSON.stringify(savedDraft)) return;
    invalidateResults();
    setDraft(next);
  }

  function patchDraft(patch: Partial<ComposerDraft>) {
    const next = updateDraft(draft, patch);
    if (edit) setEdit({ ...edit, draft: next });
    else commitDraft(next);
    return next;
  }

  function editField(field: RecapField, source: 'recap' | 'choisir' = 'recap') {
    setEdit({ field, draft: savedDraft, source });
    navigate(editScreens[field]);
  }

  function returnToRecap(field: RecapField) {
    returnFocus.current = field;
    setEdit(null);
    navigate('recap', true);
  }

  function goNext(patch: Partial<ComposerDraft> = {}) {
    if (edit) {
      commitDraft(updateDraft(draft, patch));
      returnToRecap(edit.field);
      return;
    }
    const next = patchDraft(patch);
    const screens = compositionSteps(next);
    const target = screens[screens.findIndex((screen) => screen === step) + 1];
    if (target) navigate(target);
  }

  function goBack() {
    if (edit) {
      if (edit.source === 'choisir') {
        setEdit(null);
        navigate('choisir', true);
      } else {
        returnToRecap(edit.field);
      }
      return;
    }
    const previous =
      itinerary[itinerary.findIndex((screen) => screen === step) - 1];
    goTo(previous ?? 'accueil');
  }

  function stopSearch(target: ComposerStep) {
    setEdit(null);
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
      setProjectChoices(emptyProject);
      setExpert(false);
      setConfirmed(false);
      setAdjustment('');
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
              {step === 'coordonnees' ? (
                <strong>{detail}</strong>
              ) : (
                <>
                  <strong>{phases[phase] ?? '4 étapes'}</strong>
                  {detail ? ' · ' + detail : ''}
                </>
              )}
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
            onEdit={editField}
            editingField={editingField}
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
              onProjectChoice={(key, value) => {
                if (projectChoices[key] === value) return;
                setConfirmed(false);
                setProjectChoices((choices) => ({ ...choices, [key]: value }));
              }}
              onSelect={(id) => {
                if (id !== selectedId) setConfirmed(false);
                setSelectedId(id);
                setExpert(false);
              }}
              expert={expert}
              onExpert={() => {
                setConfirmed(false);
                setExpert(true);
                navigate('projet');
              }}
              onNavigate={goTo}
              onEditField={(field) => editField(field, 'choisir')}
              adjustment={adjustment}
              onAdjustmentChange={setAdjustment}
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
    </div>
  );
}
