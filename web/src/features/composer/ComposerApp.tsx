import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type {
  ParcoursConfig,
  ParcoursRequest,
  ParcoursResponse,
} from '../../../../api/src/contracts/parcours.ts';
import {
  chargerConfigParcours,
  recommanderAromes,
} from '../../services/parcours-service.ts';
import { ComposerHome } from './ComposerHome.tsx';
import { ComposerDemoGuide } from './ComposerDemoGuide.tsx';
import { ComposerOutcome } from './ComposerOutcome.tsx';
import { ComposerScene } from './ComposerScene.tsx';
import { ComposerSteps } from './ComposerSteps.tsx';
import {
  detectFruitIds,
  effectiveFruits,
  tasteTerms,
  productLabel,
} from './catalog.ts';
import type {
  ComposerContact,
  ComposerDraft,
  ComposerProject,
  ComposerStep,
  CompositionStep,
  RecapField,
} from './composer-types.ts';
import { compositionTheme, nextThemeIngredient } from './composer-theme.ts';
import { adjustPrompt } from './composer-prompt.ts';
import { yogurtMarks, yogurtVisualFor } from './composer-yogurt-media.ts';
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

const exampleContact: ComposerContact = {
  name: 'Camille Martin',
  company: 'Les Desserts d’Avoine',
  email: 'camille.martin@example.com',
  phone: '06 39 98 12 34',
};

const leaveMessage =
  'Revenir à l’accueil ? Votre composition et les modifications en cours seront perdues.';

function historyPosition(): number | null {
  const position: unknown = window.history.state?.composerPosition;
  return typeof position === 'number' && Number.isInteger(position)
    ? position
    : null;
}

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

function parcoursInput(draft: ComposerDraft): ParcoursRequest {
  return {
    product: draft.product,
    // Le premier fruit est le principal : respecter le choix, pas l’ordre du guide.
    fruits: draft.fruits,
    tastes: draft.tastes.trim() || null,
    q1: draft.q1,
    q2: draft.q2,
    sugar: draft.sugar,
    desc: draft.desc.trim() || null,
  };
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
  const [config, setConfig] = useState<ParcoursConfig | null>(null);
  const cacheFruits =
    config?.mode === 'cache' ? (config.fruits_recommandes ?? []) : undefined;
  const [demoGuideDismissed, setDemoGuideDismissed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void chargerConfigParcours(controller.signal).then((value) => {
      if (!controller.signal.aborted) setConfig(value);
    });
    return () => controller.abort();
  }, []);
  const [savedDraft, setDraft] = useState(emptyDraft);
  const [edit, setEdit] = useState<{
    field: RecapField;
    draft: ComposerDraft;
    source: 'recap' | 'choisir';
    themeIngredient: string | undefined;
  } | null>(null);
  const draft = edit?.draft ?? savedDraft;
  const [themeIngredient, setThemeIngredient] = useState<string | undefined>();
  const [furthestPhase, setFurthestPhase] = useState(0);
  const editingField = edit?.field;
  const [adjustment, setAdjustment] = useState('');
  const [projectChoices, setProjectChoices] = useState(emptyProject);
  const projectReady = Object.values(projectChoices).every(Boolean);
  const [contact, setContact] = useState(exampleContact);
  const [response, setResponse] = useState<ParcoursResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expert, setExpert] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mainElement = useRef<HTMLElement>(null);
  const returnFocus = useRef<RecapField | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const currentEntry = useRef({
    hash: window.location.hash,
    position: historyPosition() ?? 0,
  });
  const restoringEntry = useRef(false);
  const searchFrom = useRef<'recap' | 'ajuster'>('recap');
  const [scrolled, setScrolled] = useState(false);
  const [direction, setDirection] = useState(1);
  const phase = step === 'accueil' ? -1 : phaseFor(step);
  const hasTaste =
    savedDraft.fruits.length > 0 || Boolean(savedDraft.tastes.trim());
  const validSelection = Boolean(
    expert || response?.aromes.some((arome) => arome.id === selectedId),
  );
  // Une étape visitée reste accessible tant que ses prérequis sont valides.
  const phaseTargets: (ComposerStep | null)[] = [
    furthestPhase >= 1 && savedDraft.product && hasTaste ? 'recap' : null,
    furthestPhase >= 1 && response
      ? response.sans_resultat
        ? 'sans-resultat'
        : 'choisir'
      : null,
    furthestPhase >= 2 && validSelection ? 'projet' : null,
    furthestPhase >= 3 && validSelection && projectReady
      ? confirmed && step !== 'confirmation'
        ? 'confirmation'
        : 'coordonnees'
      : null,
  ];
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
  const theme = compositionTheme(
    draft,
    step,
    edit ? edit.themeIngredient : themeIngredient,
  );
  const needsLeaveConfirmation =
    step !== 'confirmation' &&
    (JSON.stringify(draft) !== JSON.stringify(emptyDraft) ||
      JSON.stringify(savedDraft) !== JSON.stringify(emptyDraft));

  const invalidateResults = useCallback(() => {
    setResponse(null);
    setSelectedId(null);
    setExpert(false);
    setConfirmed(false);
    setAdjustment('');
  }, []);

  const resetComposer = useCallback(() => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    returnFocus.current = null;
    searchFrom.current = 'recap';
    setEdit(null);
    setDraft(emptyDraft);
    setThemeIngredient(undefined);
    setProjectChoices(emptyProject);
    setContact(exampleContact);
    setFurthestPhase(0);
    invalidateResults();
    setError(null);
  }, [invalidateResults]);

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
      const entry = {
        hash: window.location.hash,
        position: historyPosition(),
      };
      const previous = currentEntry.current;

      if (restoringEntry.current) {
        restoringEntry.current = false;
        if (
          entry.position === previous.position &&
          entry.hash === previous.hash
        )
          return;
      }

      const hash = entry.hash.slice(1);
      if (
        (!hash || hash === 'accueil') &&
        needsLeaveConfirmation &&
        !window.confirm(leaveMessage)
      ) {
        // popstate intervient après le déplacement de l'historique.
        // Revenir à l'entrée précédente en conservant la composition.
        if (entry.position !== null && entry.position !== previous.position) {
          restoringEntry.current = true;
          window.history.go(previous.position - entry.position);
        } else {
          const position = previous.position + 1;
          const restoredHash = previous.hash || '#accueil';
          window.history.replaceState(
            { composerPosition: position },
            '',
            restoredHash,
          );
          currentEntry.current = { hash: restoredHash, position };
        }
        return;
      }

      const position = entry.position ?? previous.position + 1;
      currentEntry.current = { hash: entry.hash, position };
      if (entry.position === null) {
        window.history.replaceState({ composerPosition: position }, '');
      }

      setEdit(null);
      activeRequest.current?.abort();
      activeRequest.current = null;
      const wizard = compositionSteps(savedDraft);
      const composition = wizard.find((screen) => hash === screen);
      const result = outcomeSteps.find((screen) => hash === screen);
      const hasTaste =
        savedDraft.fruits.length > 0 || Boolean(savedDraft.tastes.trim());
      if (!hash || hash === 'accueil') {
        resetComposer();
        setStep('accueil');
      } else if (
        composition === 'produit' ||
        (composition &&
          savedDraft.product &&
          (composition === 'envie' || composition === 'gout' || hasTaste))
      ) {
        setStep(composition);
      } else if (result === 'choisir' && response && furthestPhase >= 1) {
        setStep(response.sans_resultat ? 'sans-resultat' : result);
      } else if (
        (result === 'ajuster' &&
          response &&
          !response.sans_resultat &&
          furthestPhase >= 1) ||
        (result === 'sans-resultat' &&
          response?.sans_resultat &&
          furthestPhase >= 1) ||
        (result === 'projet' && validSelection && furthestPhase >= 2) ||
        (result === 'confirmation' && confirmed && furthestPhase >= 3)
      ) {
        setStep(result);
      } else if (
        result === 'coordonnees' &&
        validSelection &&
        furthestPhase >= 3
      ) {
        const target = projectReady ? 'coordonnees' : 'projet';
        window.history.replaceState(
          { composerPosition: position },
          '',
          '#' + target,
        );
        currentEntry.current.hash = '#' + target;
        setStep(target);
      } else {
        const fallback = hasTaste
          ? 'recap'
          : savedDraft.product
            ? 'produit'
            : 'accueil';
        window.history.replaceState(
          { composerPosition: position },
          '',
          '#' + fallback,
        );
        currentEntry.current.hash = '#' + fallback;
        if (fallback === 'accueil') resetComposer();
        setStep(fallback);
      }
      setError(null);
    }
    window.addEventListener('popstate', restoreStep);
    return () => window.removeEventListener('popstate', restoreStep);
  }, [
    savedDraft,
    response,
    validSelection,
    furthestPhase,
    projectReady,
    confirmed,
    needsLeaveConfirmation,
    resetComposer,
  ]);

  useEffect(() => {
    window.history.replaceState(
      { composerPosition: currentEntry.current.position },
      '',
    );
  }, []);

  function navigate(target: ComposerStep, replace = false) {
    setDirection(
      screenOrder.indexOf(target) < screenOrder.indexOf(step) ? -1 : 1,
    );
    const hash = '#' + target;
    if (window.location.hash !== hash) {
      const position = currentEntry.current.position + (replace ? 0 : 1);
      const state = { composerPosition: position };
      if (replace) window.history.replaceState(state, '', hash);
      else window.history.pushState(state, '', hash);
      currentEntry.current = { hash, position };
    }
    setStep(target);
    setFurthestPhase((previous) => Math.max(previous, phaseFor(target)));
    setError(null);
  }

  function goTo(target: ComposerStep) {
    if (target === 'accueil') {
      if (needsLeaveConfirmation && !window.confirm(leaveMessage)) return;
      restart();
      return;
    }
    if (target === 'confirmation') setConfirmed(true);
    navigate(target);
  }

  function goToPhase(target: ComposerStep | null) {
    if (!target || target === step || edit || step === 'chargement') return;
    navigate(target);
  }

  function commitDraft(next: ComposerDraft) {
    if (JSON.stringify(next) === JSON.stringify(savedDraft)) return;
    if (
      JSON.stringify(parcoursInput(next)) !==
      JSON.stringify(parcoursInput(savedDraft))
    )
      invalidateResults();
    setDraft(next);
  }

  function patchDraft(patch: Partial<ComposerDraft>) {
    const next = updateDraft(draft, patch);
    const updateThemeIngredient = (active?: string) =>
      patch.fruits !== undefined || patch.tastes !== undefined
        ? nextThemeIngredient(draft, next, active)
        : active;
    if (edit)
      setEdit({
        ...edit,
        draft: next,
        themeIngredient: updateThemeIngredient(edit.themeIngredient),
      });
    else {
      setThemeIngredient(updateThemeIngredient);
      commitDraft(next);
    }
    return next;
  }

  function editField(field: RecapField, source: 'recap' | 'choisir' = 'recap') {
    setEdit({ field, draft: savedDraft, source, themeIngredient });
    navigate(editScreens[field]);
  }

  function returnToRecap(field: RecapField) {
    returnFocus.current = field;
    setEdit(null);
    navigate('recap', true);
  }

  function goNext(patch: Partial<ComposerDraft> = {}) {
    if (edit) {
      const next = updateDraft(draft, patch);
      setThemeIngredient(
        nextThemeIngredient(draft, next, edit.themeIngredient),
      );
      commitDraft(next);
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
    // En revenant au récapitulatif sans modifier la composition, reprendre
    // le résultat de cette recherche, et non déclencher un nouvel appel IA.
    if (from === 'recap' && response) {
      navigate(response.sans_resultat ? 'sans-resultat' : 'choisir');
      return;
    }
    const controller = new AbortController();
    const nextDraft = extra.trim() ? adjustPrompt(draft, extra) : draft;
    const input = parcoursInput(nextDraft);
    activeRequest.current = controller;
    searchFrom.current = from;
    setError(null);
    setStep('chargement');
    // En cache, la réponse peut arriver avant la fin de la goutte (29 images).
    // Le calcul réseau commence immédiatement ; ne retenir l'écran que pour
    // la composition compatible, et jamais en mode mouvement réduit.
    const drop =
      from === 'recap' &&
      nextDraft.product === 'yaourt' &&
      (!nextDraft.envie || nextDraft.envie === 'exotique') &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      yogurtVisualFor(
        'chargement',
        effectiveFruits(nextDraft.fruits, nextDraft.q1),
        nextDraft.q1,
        nextDraft.q2,
        nextDraft.sugar,
        true,
      ).target === yogurtMarks.aroma;
    const animationEnd = drop ? performance.now() + 1450 : 0;

    try {
      const result = await recommanderAromes(input, controller.signal);
      if (controller.signal.aborted) return;
      const remaining = animationEnd - performance.now();
      if (remaining > 0) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            window.clearTimeout(timer);
            controller.signal.removeEventListener('abort', finish);
            resolve();
          };
          const timer = window.setTimeout(finish, remaining);
          controller.signal.addEventListener('abort', finish, { once: true });
        });
      }
      if (controller.signal.aborted) return;
      setResponse(result);
      setSelectedId(null);
      setExpert(false);
      setConfirmed(false);
      setAdjustment('');
      if (extra.trim()) setDraft(nextDraft);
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
    resetComposer();
    navigate('accueil');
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

  const selectedNotes = expert
    ? []
    : (response?.aromes.find((arome) => arome.id === selectedId)?.aromes ?? []);
  const selectedNote = selectedNotes[0];
  const summaryFruits = [
    ...new Set([
      ...selectedNotes.flatMap((note) => {
        const ids = detectFruitIds(note);
        return ids.length ? ids : [note];
      }),
      ...visual.fruits,
    ]),
  ];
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
            onClick={() => goTo('accueil')}
            className="composer-brand"
            aria-label="Givaudan, retour à l’accueil"
          >
            Givaudan
          </button>
          {step !== 'accueil' && (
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
                  const target = phaseTargets[index];
                  const complete =
                    index < phase ||
                    (target !== null &&
                      index < furthestPhase &&
                      index !== phase) ||
                    (index === 3 && confirmed);
                  const current = index === phase;
                  const enabled = Boolean(
                    target && target !== step && !edit && step !== 'chargement',
                  );
                  const fill = current
                    ? progress
                    : complete
                      ? 1
                      : target
                        ? 0.5
                        : 0;
                  return (
                    <li key={label} data-current={current} data-done={complete}>
                      <button
                        type="button"
                        className="composer-progress-button"
                        disabled={!enabled}
                        aria-current={current ? 'step' : undefined}
                        aria-label={
                          'Étape ' +
                          (index + 1) +
                          ' sur 4 · ' +
                          label +
                          (current && detail ? ' · ' + detail : '')
                        }
                        title={
                          enabled
                            ? 'Aller à l’étape « ' + label + ' »'
                            : undefined
                        }
                        onClick={() => goToPhase(target)}
                      >
                        <span
                          className="composer-progress-step"
                          aria-hidden="true"
                        >
                          <small>
                            {complete ? <Check size={12} /> : index + 1}
                          </small>
                          <span className="composer-progress-name">
                            {label}
                          </span>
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
                            {
                              '--composer-progress-fill': fill,
                            } as CSSProperties
                          }
                        />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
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
            demoFruits={cacheFruits}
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
              demoGuideShown={
                demoGuideDismissed &&
                config?.mode === 'cache' &&
                Boolean(config.choix_recommandes?.length)
              }
              selectedId={selectedId}
              projectChoices={projectChoices}
              contact={contact}
              onContactChange={(key, value) => {
                if (contact[key] === value) return;
                setConfirmed(false);
                setContact((previous) => ({ ...previous, [key]: value }));
              }}
              onProjectChoice={(key, value) => {
                if (projectChoices[key] === value) return;
                setConfirmed(false);
                setProjectChoices((choices) => ({ ...choices, [key]: value }));
              }}
              onSelect={(id) => {
                if (id !== selectedId || expert) setConfirmed(false);
                setSelectedId(id);
                setExpert(false);
              }}
              expert={expert}
              onExpert={() => {
                setConfirmed(false);
                setSelectedId(null);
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
                  fruits={
                    step === 'projet' || step === 'confirmation'
                      ? visual.fruits
                      : summaryFruits
                  }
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
      {config?.mode === 'cache' &&
        (step === 'produit' || step === 'envie') &&
        !demoGuideDismissed && (
          <ComposerDemoGuide
            choices={config.choix_recommandes}
            onClose={() => {
              setDemoGuideDismissed(true);
              mainElement.current
                ?.querySelector('h1')
                ?.focus({ preventScroll: true });
            }}
          />
        )}
    </div>
  );
}
