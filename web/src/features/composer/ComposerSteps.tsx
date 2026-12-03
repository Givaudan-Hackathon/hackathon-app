import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { IngredientImage } from '../recommendations/IngredientImage.tsx';
import {
  ENVIES,
  NUANCES,
  PRODUCTS,
  SUGARS,
  TEXTURES,
  allMarket,
  detectFruitIds,
  effectiveFruits,
  envieFor,
  fruitLabel,
  marketAttribution,
  marketFor,
  productFromText,
  productLabel,
  tasteTerms,
} from './catalog.ts';
import type {
  ComposerDraft,
  CompositionStep,
  RecapField,
} from './composer-types.ts';
import { displayPrompt, editPrompt, recapPrompt } from './composer-prompt.ts';
import './composer-steps.css';

type Patch = Partial<ComposerDraft>;
type Tone = CSSProperties & { '--choice-color': string };
type StepProps = {
  draft: ComposerDraft;
  onPatch(patch: Patch): void;
  onNext(patch?: Patch): void;
  nextLabel?: string;
  demoFruits?: readonly string[];
};

export interface ComposerStepsProps extends StepProps {
  step: CompositionStep;
  scene: ReactNode;
  error: string | null;
  onBack(): void;
  onEdit(field: RecapField): void;
  editingField?: RecapField;
  onSubmit(): void;
}

function heading(step: CompositionStep, product: string) {
  const name = productLabel(product).toLocaleLowerCase('fr');
  const titles = {
    produit: 'Quel produit préparez-vous ?',
    envie: 'Une envie pour votre ' + name + ' ?',
    gout: 'Quel goût pour votre ' + name + ' ?',
    nuance: 'Votre mangue, plutôt…',
    precisions: 'Quelques précisions sur votre ' + name,
    recap: 'Voici votre ' + name,
  };
  return titles[step];
}

const MAX_FRUITS = 4;
const MAX_TASTES_LENGTH = 200;
const DISPLAY_NUMBER = new Intl.NumberFormat('fr-FR');

function navigateChoices(
  event: KeyboardEvent<HTMLDivElement>,
  select: boolean,
) {
  const directions: Partial<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowUp: -1,
    ArrowRight: 1,
    ArrowDown: 1,
  };
  const direction = directions[event.key];
  if (direction === undefined) return;
  const choices = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      ':scope > button:not(:disabled)',
    ),
  ];
  const current = choices.findIndex((choice) => choice === event.target);
  if (current < 0) return;
  const next = choices[(current + direction + choices.length) % choices.length];
  event.preventDefault();
  next.focus();
  if (select) next.click();
}

function showSelectionLimit(button: HTMLButtonElement) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  button.animate(
    [
      { translate: '0' },
      { translate: '5px' },
      { translate: '-5px' },
      { translate: '0' },
    ],
    { duration: 300 },
  );
}

function ChoiceRow({
  children,
  label,
  className = '',
  keyboard,
}: {
  children: ReactNode;
  label: string;
  className?: string;
  keyboard?: 'move' | 'select';
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const rail = row;
    const update = () => {
      const previous = row.scrollLeft > 4;
      const next = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
      setEdges((current) =>
        current.previous === previous && current.next === next
          ? current
          : { previous, next },
      );
    };
    update();
    function scrollWithWheel(event: WheelEvent) {
      if (
        event.ctrlKey ||
        event.shiftKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY)
      )
        return;
      const delta =
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? rail.clientWidth
            : 1);
      const maximum = rail.scrollWidth - rail.clientWidth;
      const canScroll =
        delta < 0 ? rail.scrollLeft > 2 : rail.scrollLeft < maximum - 2;
      if (!canScroll || !event.cancelable) return;
      event.preventDefault();
      rail.scrollLeft += delta;
    }
    row.addEventListener('wheel', scrollWithWheel, { passive: false });
    row.addEventListener('scroll', update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(row);
    for (const card of row.children) resize.observe(card);
    return () => {
      resize.disconnect();
      row.removeEventListener('scroll', update);
      row.removeEventListener('wheel', scrollWithWheel);
    };
  }, [children]);

  function scroll(direction: number) {
    const row = track.current;
    if (!row) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches
      ? 'instant'
      : 'smooth';
    row.scrollBy({ left: direction * row.clientWidth * 0.75, behavior });
  }

  return (
    <div
      className={`composer-choice-scroller ${className}`}
      data-prev={edges.previous || undefined}
      data-next={edges.next || undefined}
    >
      <div
        className="composer-choice-row"
        ref={track}
        role="group"
        aria-label={label}
        onKeyDown={
          keyboard
            ? (event) => navigateChoices(event, keyboard === 'select')
            : undefined
        }
      >
        {children}
      </div>
      {edges.previous ? (
        <button
          className="composer-scroll-arrow composer-scroll-prev"
          type="button"
          onClick={() => scroll(-1)}
          aria-label={`Choix précédents, ${label}`}
        >
          <ChevronLeft aria-hidden size={19} />
        </button>
      ) : null}
      {edges.next ? (
        <button
          className="composer-scroll-arrow composer-scroll-next"
          type="button"
          onClick={() => scroll(1)}
          aria-label={`Choix suivants, ${label}`}
        >
          <ChevronRight aria-hidden size={19} />
        </button>
      ) : null}
    </div>
  );
}

function ChoiceCard({
  name,
  detail,
  image,
  color,
  selected,
  type,
  disabled = false,
  onPick,
}: {
  name: string;
  detail: string;
  image: string;
  color: string;
  selected: boolean;
  type: 'product' | 'profile';
  disabled?: boolean;
  onPick(): void;
}) {
  return (
    <button
      type="button"
      className={`composer-choice composer-choice--${type}`}
      aria-pressed={selected}
      style={{ '--choice-color': color } as Tone}
      onClick={onPick}
      disabled={disabled}
    >
      <span className="composer-choice-image">
        <img src={image} alt="" loading="lazy" />
      </span>
      <span className="composer-choice-body">
        <strong>{name}</strong>
        <span>{detail}</span>
      </span>
    </button>
  );
}

function ProductStep({ draft, onNext, onPatch, nextLabel }: StepProps) {
  const freeProduct = PRODUCTS.some(({ id }) => id === draft.product)
    ? ''
    : draft.product;
  const [input, setInput] = useState(freeProduct);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasInput = Boolean(input.trim());
  const validInput = (input.match(/\p{L}/gu)?.length ?? 0) >= 3;
  const canContinue = hasInput
    ? validInput
    : PRODUCTS.some(({ id }) => id === draft.product);

  function choose(product: string) {
    onPatch({ product, ...(product !== 'yaourt' ? { q2: null } : {}) });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canContinue) {
      setError(true);
      inputRef.current?.focus();
      return;
    }
    setError(false);
    onNext(hasInput ? { product: productFromText(input) } : undefined);
  }

  return (
    <>
      <ChoiceRow
        label="Produits proposés"
        className="composer-products-row"
        keyboard="move"
      >
        {PRODUCTS.map((product) => {
          const market = marketFor(product.id);
          const top = market.top
            .filter((id) => market.aromes[id] >= 2)
            .slice(0, 2);
          return (
            <ChoiceCard
              key={product.id}
              name={product.label}
              detail={
                top.length
                  ? `Souvent : ${top.map((id) => fruitLabel(id).toLowerCase()).join(', ')}`
                  : `${DISPLAY_NUMBER.format(market.n)} produits au catalogue`
              }
              image={`/assets/composer/sprites/s-${product.sprite}.png`}
              color={product.color}
              selected={!hasInput && draft.product === product.id}
              type="product"
              onPick={() => {
                setInput('');
                setError(false);
                choose(product.id);
              }}
            />
          );
        })}
      </ChoiceRow>
      <form className="composer-dock-inline" onSubmit={submit} noValidate>
        <label htmlFor="composer-other-product">Un autre produit ?</label>
        <input
          id="composer-other-product"
          ref={inputRef}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setError(false);
          }}
          placeholder="un biscuit, une sauce…"
          autoComplete="off"
          maxLength={100}
          aria-invalid={error}
          aria-describedby={error ? 'composer-product-error' : undefined}
        />
        <button
          className="composer-primary"
          type="submit"
          disabled={!canContinue}
        >
          {nextLabel ?? 'Continuer'} <ArrowRight size={18} aria-hidden />
        </button>
        {error ? (
          <p
            className="composer-dock-error"
            id="composer-product-error"
            role="alert"
          >
            Indiquez le produit que vous préparez, par exemple un biscuit.
          </p>
        ) : null}
      </form>
    </>
  );
}

type EnvieTab = keyof typeof ENVIES;
const ENVIE_TABS = [
  { id: 'ambiance', name: 'Une ambiance' },
  { id: 'voyage', name: 'Un voyage' },
] as const;

function EnvieStep({ draft, onNext, onPatch, nextLabel }: StepProps) {
  const [tab, setTab] = useState<EnvieTab>(
    ENVIES.voyage.some(({ id }) => id === draft.envie) ? 'voyage' : 'ambiance',
  );
  const current = envieFor(draft.envie);
  const choices = ENVIES[tab];

  return (
    <>
      <div className="composer-tabs" role="tablist" aria-label="Type d’envie">
        {ENVIE_TABS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            id={`composer-tab-${id}`}
            role="tab"
            aria-selected={tab === id}
            aria-controls="composer-envie-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')
                return;
              event.preventDefault();
              const next = id === 'ambiance' ? 'voyage' : 'ambiance';
              setTab(next);
              document.getElementById(`composer-tab-${next}`)?.focus();
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        className="composer-envie-panel"
        id="composer-envie-panel"
        role="tabpanel"
        aria-labelledby={`composer-tab-${tab}`}
      >
        {current && !choices.some(({ id }) => id === current.id) ? (
          <p className="composer-dock-hint" role="status">
            Envie choisie : <strong>{current.title}</strong>
          </p>
        ) : null}
        <ChoiceRow
          key={tab}
          label={ENVIE_TABS.find(({ id }) => id === tab)?.name ?? 'Envies'}
          className="composer-envies-row"
        >
          {choices.map((choice) => (
            <button
              className="composer-envie-card"
              key={choice.id}
              type="button"
              style={{ '--choice-color': choice.color } as Tone}
              aria-pressed={draft.envie === choice.id}
              onClick={() =>
                onPatch({ envie: draft.envie === choice.id ? null : choice.id })
              }
            >
              <span>
                {'eyebrow' in choice ? (
                  <span className="composer-envie-country">
                    {choice.eyebrow}
                  </span>
                ) : null}
                <strong>{choice.title}</strong>
              </span>
              <span className="composer-envie-notes">
                {choice.notes.slice(0, 3).join(', ')}…
              </span>
            </button>
          ))}
        </ChoiceRow>
      </div>
      <div className="composer-dock-actions">
        {draft.envie || nextLabel ? (
          <button
            type="button"
            className="composer-primary"
            onClick={() => onNext()}
          >
            {nextLabel ?? 'Continuer'} <ArrowRight size={18} aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            className="composer-primary"
            onClick={() => onNext({ envie: null })}
          >
            Passer cette étape <ArrowRight size={18} aria-hidden />
          </button>
        )}
      </div>
    </>
  );
}

function FruitChip({
  id,
  selected,
  onPick,
}: {
  id: string;
  selected: boolean;
  onPick(button: HTMLButtonElement): void;
}) {
  return (
    <button
      type="button"
      className="composer-fruit-chip"
      aria-pressed={selected}
      data-fruit-id={id}
      onClick={(event) => onPick(event.currentTarget)}
    >
      <IngredientImage
        ingredient={id}
        source={
          id === 'menthe' ? '/assets/composer/sprites/s-menthe.png' : undefined
        }
        decorative
        hideMissing
      />
      {fruitLabel(id)}
    </button>
  );
}

function TasteGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="composer-taste-group">
      <h2>{title}</h2>
      <div className="composer-taste-list">{children}</div>
    </section>
  );
}

function TasteStep({
  draft,
  onNext,
  onPatch,
  nextLabel,
  demoFruits,
}: StepProps) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [limit, setLimit] = useState('');
  const tasteInput = useRef<HTMLInputElement>(null);
  const tasteRows = useRef<HTMLDivElement>(null);
  const free = tasteTerms(draft.tastes);
  const envie = envieFor(draft.envie);
  const hinted = [...new Set(envie?.notes.flatMap(detectFruitIds) ?? [])];
  const options = (
    demoFruits ?? (hinted.length ? hinted : allMarket.top)
  ).filter((id) => !draft.fruits.includes(id));
  const hasTaste = draft.fruits.length > 0 || free.length > 0;
  const hasUnsupportedTaste = Boolean(
    demoFruits &&
    (free.length > 0 ||
      draft.fruits.some((fruit) => !demoFruits.includes(fruit))),
  );
  const canContinue = hasTaste && !hasUnsupportedTaste;

  function focusFruit(id: string) {
    requestAnimationFrame(() => {
      const button = tasteRows.current?.querySelector<HTMLButtonElement>(
        `[data-fruit-id="${CSS.escape(id)}"]`,
      );
      (button ?? tasteInput.current)?.focus({ preventScroll: true });
      const rail = button?.closest('.composer-choice-row');
      if (!button || !rail) return;
      const item = button.getBoundingClientRect();
      const bounds = rail.getBoundingClientRect();
      const inset = 8;
      if (button.getAttribute('aria-pressed') === 'true') {
        rail.scrollTo({
          left: Math.max(
            0,
            rail.scrollLeft + item.right - bounds.right + inset,
          ),
          behavior: 'instant',
        });
      } else if (
        item.left < bounds.left + inset ||
        item.right > bounds.right - inset
      ) {
        rail.scrollBy({
          left:
            item.left < bounds.left + inset
              ? item.left - bounds.left - inset
              : item.right - bounds.right + inset,
          behavior: 'instant',
        });
      }
    });
  }

  function toggleFruit(id: string, button: HTMLButtonElement) {
    const selected = draft.fruits.includes(id);
    if (!selected && demoFruits && !demoFruits.includes(id)) return;
    const fruits = selected
      ? draft.fruits.filter((fruit) => fruit !== id)
      : [...draft.fruits, id];
    const q1 = fruits.includes('mangue') ? draft.q1 : null;
    if (!selected && effectiveFruits(fruits, q1).length > MAX_FRUITS) {
      setLimit(
        `Vous pouvez choisir jusqu’à ${MAX_FRUITS} fruits. Retirez-en un pour ajouter ${fruitLabel(id).toLowerCase()}.`,
      );
      showSelectionLimit(button);
      return;
    }
    setLimit('');
    onPatch({ fruits, q1 });
    setFeedback(`${selected ? 'Retiré' : 'Ajouté'} : ${fruitLabel(id)}.`);
    focusFruit(id);
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demoFruits) return;
    const parts = tasteTerms(input);
    if (!parts.length) {
      tasteInput.current?.focus();
      return;
    }
    const fruits = [...draft.fruits];
    const tastes = [...free];
    const added = [];
    let tooMany = false;
    let tooLong = false;
    for (const part of parts) {
      const ids = detectFruitIds(part);
      if (ids.length) {
        for (const id of ids) {
          if (fruits.includes(id)) continue;
          if (effectiveFruits([...fruits, id], draft.q1).length > MAX_FRUITS) {
            tooMany = true;
            continue;
          }
          fruits.push(id);
          added.push(fruitLabel(id));
        }
      } else {
        const name = part.replace(/\s+/g, ' ');
        if (
          tastes.some(
            (taste) =>
              taste.toLocaleLowerCase('fr-FR') ===
              name.toLocaleLowerCase('fr-FR'),
          )
        )
          continue;
        if ([...tastes, name].join(', ').length > MAX_TASTES_LENGTH) {
          tooLong = true;
          continue;
        }
        tastes.push(name);
        added.push(name);
      }
    }
    if (added.length) onPatch({ fruits, tastes: tastes.join(', ') });
    if (!tooMany && !tooLong) setInput('');
    setFeedback(
      added.length
        ? `Ajouté : ${added.join(', ')}.`
        : !tooMany && !tooLong
          ? 'Ces goûts sont déjà dans votre sélection.'
          : '',
    );
    setLimit(
      [
        tooMany ? `Vous pouvez choisir jusqu’à ${MAX_FRUITS} fruits.` : '',
        tooLong ? 'La liste de goûts supplémentaires est trop longue.' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    tasteInput.current?.focus();
  }

  return (
    <>
      <div
        className="composer-taste-rows"
        ref={tasteRows}
        data-demo={demoFruits ? true : undefined}
      >
        <ChoiceRow label="Sélection des goûts">
          {hasTaste ? (
            <TasteGroup title="Votre sélection">
              {draft.fruits.map((id) => (
                <FruitChip
                  key={id}
                  id={id}
                  selected
                  onPick={(button) => toggleFruit(id, button)}
                />
              ))}
              {free.map((taste) => (
                <button
                  className="composer-fruit-chip composer-free-chip"
                  key={taste}
                  type="button"
                  aria-label={`Retirer ${taste}`}
                  onClick={() => {
                    onPatch({
                      tastes: free.filter((item) => item !== taste).join(', '),
                    });
                    tasteInput.current?.focus();
                  }}
                >
                  <X size={15} aria-hidden />
                  {taste}
                </button>
              ))}
            </TasteGroup>
          ) : null}
          {options.length ? (
            <TasteGroup
              title={
                demoFruits
                  ? 'Goûts disponibles dans cette démonstration'
                  : hinted.length
                    ? `Dans votre envie « ${envie?.title} »`
                    : 'Les plus présents dans le catalogue'
              }
            >
              {options.map((id) => (
                <FruitChip
                  key={id}
                  id={id}
                  selected={false}
                  onPick={(button) => toggleFruit(id, button)}
                />
              ))}
            </TasteGroup>
          ) : null}
        </ChoiceRow>
      </div>
      <div className="composer-taste-actions">
        {!demoFruits && (
          <form className="composer-dock-inline" onSubmit={add}>
            <label htmlFor="composer-other-taste">Un autre goût ?</label>
            <span className="composer-taste-input">
              <Search size={18} aria-hidden />
              <input
                ref={tasteInput}
                id="composer-other-taste"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Yuzu, vanille…"
                autoComplete="off"
                maxLength={MAX_TASTES_LENGTH}
              />
            </span>
            <button className="composer-secondary" type="submit">
              Ajouter
            </button>
          </form>
        )}
        <div className="composer-dock-actions">
          <button
            type="button"
            className="composer-primary"
            disabled={!canContinue}
            aria-describedby={
              !canContinue ? 'composer-taste-required' : undefined
            }
            onClick={() => onNext()}
          >
            {nextLabel ?? 'Continuer'} <ArrowRight size={18} aria-hidden />
          </button>
          {!canContinue ? (
            <p className="composer-dock-hint" id="composer-taste-required">
              {hasUnsupportedTaste
                ? 'Retirez les goûts qui ne sont pas disponibles dans cette démonstration.'
                : demoFruits?.length === 0
                  ? 'Le parcours de démonstration est momentanément indisponible.'
                  : 'Choisissez au moins un goût.'}
            </p>
          ) : null}
        </div>
      </div>
      {!demoFruits && (
        <p className="composer-catalog-attribution">{marketAttribution}</p>
      )}
      <p className="sr-only" aria-live="polite">
        {feedback}
      </p>
      {limit ? (
        <p className="composer-dock-hint" role="status">
          {limit}
        </p>
      ) : null}
    </>
  );
}

function NuanceStep({
  draft,
  onNext,
  onPatch,
  nextLabel,
  demoFruits,
}: StepProps) {
  const resultingFruits = effectiveFruits(draft.fruits, 'exotique');
  const noPassionSlot =
    resultingFruits.length > MAX_FRUITS ||
    Boolean(
      demoFruits &&
      resultingFruits.some((fruit) => !demoFruits.includes(fruit)),
    );
  return (
    <>
      <ChoiceRow
        label="Nuances de la mangue"
        className="composer-profile-row"
        keyboard="move"
      >
        {NUANCES.map((nuance) => (
          <ChoiceCard
            key={nuance.id}
            name={nuance.title}
            detail={nuance.detail}
            image={`/assets/composer/stills/${nuance.image}`}
            color={nuance.color}
            type="profile"
            selected={draft.q1 === nuance.id}
            disabled={nuance.id === 'exotique' && noPassionSlot}
            onPick={() =>
              onPatch({ q1: draft.q1 === nuance.id ? null : nuance.id })
            }
          />
        ))}
      </ChoiceRow>
      {noPassionSlot ? (
        <p className="composer-dock-hint">
          Retirez un fruit pour choisir la nuance avec une touche de passion.
        </p>
      ) : null}
      <div className="composer-dock-actions">
        <button
          className="composer-primary"
          type="button"
          onClick={() => onNext(draft.q1 ? undefined : { q1: 'nsp' })}
        >
          {nextLabel ?? (draft.q1 ? 'Continuer' : 'Je ne sais pas')}{' '}
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </>
  );
}

function PrecisionsStep({ draft, onNext, onPatch, nextLabel }: StepProps) {
  return (
    <>
      <div className="composer-precision-groups">
        {draft.product === 'yaourt' ? (
          <fieldset data-edit-field="texture" tabIndex={-1}>
            <legend>Quelle texture ?</legend>
            <div
              className="composer-textures-row composer-choice-row"
              role="group"
              aria-label="Textures du yaourt"
              onKeyDown={(event) => navigateChoices(event, true)}
            >
              {TEXTURES.map((texture) => (
                <ChoiceCard
                  key={texture.id}
                  name={texture.title}
                  detail={texture.detail}
                  image={`/assets/composer/stills/${texture.image}`}
                  color={texture.color}
                  type="profile"
                  selected={draft.q2 === texture.id}
                  onPick={() => onPatch({ q2: texture.id })}
                />
              ))}
            </div>
          </fieldset>
        ) : null}
        <fieldset data-edit-field="sucre" tabIndex={-1}>
          <legend>Et pour le sucre ?</legend>
          <div
            className="composer-sugar-options"
            onKeyDown={(event) => navigateChoices(event, true)}
          >
            {SUGARS.map((sugar) => (
              <button
                className="composer-sugar-option"
                type="button"
                key={sugar.id}
                aria-pressed={draft.sugar === sugar.id}
                onClick={() => onPatch({ sugar: sugar.id })}
              >
                <span className="composer-sugar-mark">
                  {draft.sugar === sugar.id ? (
                    <Check size={16} aria-hidden />
                  ) : null}
                </span>
                {sugar.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="composer-dock-actions">
        <button
          className="composer-primary"
          type="button"
          onClick={() => onNext()}
        >
          {nextLabel ?? 'Voir le récapitulatif'}{' '}
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </>
  );
}

function RecapStep({
  draft,
  error,
  onPatch,
  onEdit,
  onSubmit,
}: Pick<
  ComposerStepsProps,
  'draft' | 'error' | 'onPatch' | 'onEdit' | 'onSubmit'
>) {
  const description = useRef<HTMLTextAreaElement>(null);
  const basePrompt = recapPrompt(draft);
  const prompt = displayPrompt(draft, basePrompt);
  const tooLong = draft.desc.trim().length > 500;
  const rewrotePrompt =
    Boolean(prompt.trim()) && !prompt.startsWith(basePrompt);
  const [showTip, setShowTip] = useState(false);
  const promptTouched = useRef(false);
  useEffect(() => {
    const show = window.setTimeout(() => {
      if (!promptTouched.current) setShowTip(true);
    }, 6000);
    const hide = window.setTimeout(() => setShowTip(false), 10_000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);
  function dismissTip() {
    promptTouched.current = true;
    setShowTip(false);
  }
  useLayoutEffect(() => {
    const field = description.current;
    if (!field) return;
    let active = true;
    const fit = () => {
      if (!active) return;
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight + 4}px`;
    };
    fit();
    void document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => {
      active = false;
      window.removeEventListener('resize', fit);
    };
  }, [prompt]);
  const tastes = [
    ...effectiveFruits(draft.fruits, draft.q1).map(fruitLabel),
    ...tasteTerms(draft.tastes),
  ].join(', ');
  const fields: {
    key: RecapField;
    label: string;
    action: string;
    text?: string;
  }[] = [
    {
      key: 'produit',
      label: 'Produit',
      action: 'le produit',
      text: productLabel(draft.product),
    },
    {
      key: 'envie',
      label: 'Envie',
      action: 'l’envie',
      text: envieFor(draft.envie)?.title,
    },
    { key: 'gout', label: 'Goût', action: 'le goût', text: tastes },
  ];
  if (draft.fruits.includes('mangue'))
    fields.push({
      key: 'nuance',
      label: 'Nuance',
      action: 'la nuance',
      text: NUANCES.find(({ id }) => id === draft.q1)?.title,
    });
  if (draft.product === 'yaourt')
    fields.push({
      key: 'texture',
      label: 'Texture',
      action: 'la texture',
      text: TEXTURES.find(({ id }) => id === draft.q2)?.title,
    });
  fields.push({
    key: 'sucre',
    label: 'Sucre',
    action: 'le sucre',
    text: SUGARS.find(({ id }) => id === draft.sugar)?.label,
  });

  return (
    <form
      className="composer-recap-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!tooLong) onSubmit();
      }}
    >
      <div
        className="composer-recap-profile"
        role="group"
        aria-label="Vos choix"
      >
        {fields.map(({ key, label, action, text }) => (
          <button
            key={key}
            type="button"
            data-recap-field={key}
            onClick={() => onEdit(key)}
          >
            <span>{label}</span>{' '}
            <strong data-pending={!text || undefined}>
              {text || 'À préciser'}
            </strong>
            <Pencil size={14} aria-hidden />
            <small className="sr-only">Modifier {action}</small>
          </button>
        ))}
      </div>
      <div className="composer-recap-request">
        <div className="composer-recap-field">
          <label htmlFor="composer-description">Votre demande</label>
          <span id="composer-prompt-help" className="sr-only">
            Vous pouvez compléter ou reformuler la description. Pour changer le
            produit et les goûts, modifiez les choix ci-dessus.
          </span>
          <textarea
            id="composer-description"
            ref={description}
            rows={3}
            maxLength={basePrompt.length + 500}
            value={prompt}
            onFocus={dismissTip}
            onChange={(event) => {
              const text = event.target.value;
              dismissTip();
              onPatch(editPrompt(draft, text, basePrompt));
            }}
            aria-describedby="composer-prompt-help"
            aria-invalid={tooLong || undefined}
            placeholder="Décrivez votre demande."
          />
          {showTip && (
            <div className="composer-recap-tip" aria-hidden="true">
              <Pencil size={18} aria-hidden="true" />
              <span>
                Vous pouvez compléter votre demande, par exemple : « sans
                colorant ».
              </span>
            </div>
          )}
          {rewrotePrompt && (
            <p className="composer-dock-hint">
              Vos choix ci-dessus restent la base de la recherche. Ce texte est
              transmis comme précision supplémentaire.
            </p>
          )}
          {tooLong && (
            <p className="composer-dock-error" role="alert">
              Les précisions supplémentaires sont limitées à 500 caractères.
            </p>
          )}
          {error ? (
            <p className="composer-dock-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      <div className="composer-dock-actions composer-recap-actions">
        <p className="composer-privacy-note">
          <LockKeyhole size={18} aria-hidden />
          <span>
            Votre description et vos choix servent à vous proposer des arômes
            adaptés à votre projet.
          </span>
        </p>
        <button className="composer-primary" type="submit" disabled={tooLong}>
          Trouver mes arômes <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </form>
  );
}

export function ComposerSteps({
  step,
  draft,
  scene,
  error,
  onPatch,
  onNext,
  onBack,
  onEdit,
  editingField,
  onSubmit,
  demoFruits,
}: ComposerStepsProps) {
  const stepActions: StepProps = {
    draft,
    onPatch,
    onNext,
    demoFruits,
    nextLabel: editingField ? 'Enregistrer la modification' : undefined,
  };
  let content: ReactNode;
  switch (step) {
    case 'produit':
      content = <ProductStep {...stepActions} />;
      break;
    case 'envie':
      content = <EnvieStep {...stepActions} />;
      break;
    case 'gout':
      content = <TasteStep {...stepActions} />;
      break;
    case 'nuance':
      content = <NuanceStep {...stepActions} />;
      break;
    case 'precisions':
      content = <PrecisionsStep {...stepActions} />;
      break;
    case 'recap':
      content = (
        <RecapStep
          draft={draft}
          error={error}
          onPatch={onPatch}
          onEdit={onEdit}
          onSubmit={onSubmit}
        />
      );
      break;
  }

  return (
    <section
      className="composer-steps"
      data-composition-step={step}
      aria-labelledby="composer-question"
    >
      <div className="composer-wrap composer-step-head">
        <div className="composer-step-back" key={`back-${step}`}>
          {step !== 'produit' || editingField ? (
            <button type="button" className="composer-back" onClick={onBack}>
              <ArrowLeft size={17} aria-hidden />
              {editingField ? 'Annuler la modification' : 'Retour'}
            </button>
          ) : null}
        </div>
        <h1
          className="composer-title composer-step-title"
          id="composer-question"
          key={step}
          tabIndex={-1}
        >
          {heading(step, draft.product)
            .split(/\s+/u)
            .map((word, index) => (
              <Fragment key={index}>
                {index > 0 ? ' ' : ''}
                <span style={{ '--word-position': index } as CSSProperties}>
                  {word}
                </span>
              </Fragment>
            ))}
        </h1>
      </div>
      <div className="composer-stage-slot">{scene}</div>
      <div className="composer-wrap composer-dock" key={step}>
        {content}
      </div>
    </section>
  );
}
