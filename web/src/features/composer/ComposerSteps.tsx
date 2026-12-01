import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  X,
} from 'lucide-react';
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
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
import type { ComposerDraft, CompositionStep } from './composer-types.ts';
import './composer-steps.css';

type Patch = Partial<ComposerDraft>;
type Tone = CSSProperties & { '--choice-color': string };
type StepProps = {
  draft: ComposerDraft;
  onPatch(patch: Patch): void;
  onNext(patch?: Patch): void;
};

export interface ComposerStepsProps extends StepProps {
  step: CompositionStep;
  scene: ReactNode;
  error: string | null;
  onBack(): void;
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

function ChoiceRow({
  children,
  label,
  className = '',
}: {
  children: ReactNode;
  label: string;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const rail = row;
    const update = () => {
      const previous = row.scrollLeft > 2;
      const next = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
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
    <div className={`composer-choice-scroller ${className}`}>
      <div
        className="composer-choice-row"
        ref={track}
        role="group"
        aria-label={label}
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
      {selected ? (
        <span className="composer-choice-check">
          <Check aria-hidden size={16} />
        </span>
      ) : null}
    </button>
  );
}

function ProductStep({ draft, onNext }: Omit<StepProps, 'onPatch'>) {
  const freeProduct = PRODUCTS.some(({ id }) => id === draft.product)
    ? ''
    : draft.product;
  const [input, setInput] = useState(freeProduct);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function choose(product: string) {
    onNext({ product, ...(product !== 'yaourt' ? { q2: null } : {}) });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((input.match(/\p{L}/gu)?.length ?? 0) < 3) {
      setError(true);
      inputRef.current?.focus();
      return;
    }
    choose(productFromText(input));
  }

  return (
    <>
      <ChoiceRow label="Produits proposés" className="composer-products-row">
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
              selected={draft.product === product.id}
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
          maxLength={100}
          aria-invalid={error}
          aria-describedby={error ? 'composer-product-error' : undefined}
        />
        <button className="composer-secondary" type="submit">
          Continuer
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

function EnvieStep({ draft, onNext, onPatch }: StepProps) {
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
              {draft.envie === choice.id ? (
                <span className="composer-choice-check">
                  <Check aria-hidden size={16} />
                </span>
              ) : null}
            </button>
          ))}
        </ChoiceRow>
      </div>
      <div className="composer-dock-actions">
        <button
          type="button"
          className="composer-primary"
          onClick={() => onNext()}
        >
          Continuer <ArrowRight size={18} aria-hidden />
        </button>
        {!draft.envie ? (
          <button
            type="button"
            className="composer-link"
            onClick={() => onNext({ envie: null })}
          >
            Passer cette étape
          </button>
        ) : null}
      </div>
    </>
  );
}

function FruitChip({
  id,
  count,
  selected,
  onPick,
}: {
  id: string;
  count?: number;
  selected: boolean;
  onPick(): void;
}) {
  return (
    <button
      type="button"
      className="composer-fruit-chip"
      aria-pressed={selected}
      data-fruit-id={id}
      onClick={onPick}
    >
      <IngredientImage
        ingredient={id}
        source={
          id === 'menthe' ? '/assets/composer/sprites/s-menthe.png' : undefined
        }
        decorative
      />
      {fruitLabel(id)}
      {count ? (
        <small
          title={`${count} produits au catalogue`}
          aria-label={`${count} produits au catalogue`}
        >
          {DISPLAY_NUMBER.format(count)}
        </small>
      ) : null}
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

function TasteStep({ draft, onNext, onPatch }: StepProps) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const tasteInput = useRef<HTMLInputElement>(null);
  const tasteRows = useRef<HTMLDivElement>(null);
  const free = tasteTerms(draft.tastes);
  const market = marketFor(draft.product);
  const envie = envieFor(draft.envie);
  const hinted = [...new Set(envie?.notes.flatMap(detectFruitIds) ?? [])];
  const options = (hinted.length ? hinted : allMarket.top).filter(
    (id) => !draft.fruits.includes(id),
  );
  const hasTaste = draft.fruits.length > 0 || free.length > 0;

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

  function toggleFruit(id: string) {
    const selected = draft.fruits.includes(id);
    const fruits = selected
      ? draft.fruits.filter((fruit) => fruit !== id)
      : [...draft.fruits, id];
    const q1 = fruits.includes('mangue') ? draft.q1 : null;
    if (!selected && effectiveFruits(fruits, q1).length > MAX_FRUITS) {
      setFeedback(
        `Vous pouvez choisir jusqu’à ${MAX_FRUITS} fruits. Retirez-en un pour ajouter ${fruitLabel(id).toLowerCase()}.`,
      );
      return;
    }
    onPatch({ fruits, q1 });
    setFeedback(`${selected ? 'Retiré' : 'Ajouté'} : ${fruitLabel(id)}.`);
    focusFruit(id);
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      [
        added.length ? `Ajouté : ${added.join(', ')}.` : '',
        tooMany ? `Vous pouvez choisir jusqu’à ${MAX_FRUITS} fruits.` : '',
        tooLong ? 'La liste de goûts supplémentaires est trop longue.' : '',
        !added.length && !tooMany && !tooLong
          ? 'Ces goûts sont déjà dans votre sélection.'
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    tasteInput.current?.focus();
  }

  return (
    <>
      <div className="composer-taste-rows" ref={tasteRows}>
        <ChoiceRow label="Sélection des goûts">
          {hasTaste ? (
            <TasteGroup title="Votre sélection">
              {draft.fruits.map((id) => (
                <FruitChip
                  key={id}
                  id={id}
                  count={market.aromes[id]}
                  selected
                  onPick={() => toggleFruit(id)}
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
                hinted.length
                  ? `Dans votre envie « ${envie?.title} »`
                  : `Les plus présents dans le catalogue (${DISPLAY_NUMBER.format(allMarket.n)} produits)`
              }
            >
              {options.map((id) => (
                <FruitChip
                  key={id}
                  id={id}
                  count={
                    hinted.length ? market.aromes[id] : allMarket.aromes[id]
                  }
                  selected={false}
                  onPick={() => toggleFruit(id)}
                />
              ))}
            </TasteGroup>
          ) : null}
        </ChoiceRow>
      </div>
      <div className="composer-taste-actions">
        <form className="composer-dock-inline" onSubmit={add}>
          <label htmlFor="composer-other-taste">Un autre goût ?</label>
          <input
            ref={tasteInput}
            id="composer-other-taste"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="yuzu, vanille…"
            maxLength={MAX_TASTES_LENGTH}
          />
          <button className="composer-secondary" type="submit">
            Ajouter
          </button>
        </form>
        <button
          type="button"
          className="composer-primary"
          disabled={!hasTaste}
          aria-describedby={!hasTaste ? 'composer-taste-required' : undefined}
          onClick={() => onNext()}
        >
          Continuer <ArrowRight size={18} aria-hidden />
        </button>
      </div>
      {!hasTaste ? (
        <p className="composer-dock-hint" id="composer-taste-required">
          Choisissez au moins un goût.
        </p>
      ) : null}
      <p className="composer-catalog-attribution">{marketAttribution}</p>
      <p
        className={feedback ? 'composer-dock-hint' : 'sr-only'}
        aria-live="polite"
      >
        {feedback}
      </p>
    </>
  );
}

function NuanceStep({ draft, onNext }: Omit<StepProps, 'onPatch'>) {
  const noPassionSlot =
    effectiveFruits(draft.fruits, 'exotique').length > MAX_FRUITS;
  return (
    <>
      <ChoiceRow label="Nuances de la mangue" className="composer-profile-row">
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
            onPick={() => onNext({ q1: nuance.id })}
          />
        ))}
      </ChoiceRow>
      {noPassionSlot ? (
        <p className="composer-dock-hint">
          Retirez un fruit pour choisir la nuance avec une touche de passion.
        </p>
      ) : null}
      <button
        className="composer-link"
        type="button"
        onClick={() => onNext({ q1: 'nsp' })}
      >
        Je ne sais pas
      </button>
    </>
  );
}

function PrecisionsStep({ draft, onNext, onPatch }: StepProps) {
  return (
    <>
      <div className="composer-precision-groups">
        {draft.product === 'yaourt' ? (
          <fieldset>
            <legend>Quelle texture ?</legend>
            <ChoiceRow
              label="Textures du yaourt"
              className="composer-textures-row"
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
                  onPick={() =>
                    onPatch({ q2: draft.q2 === texture.id ? null : texture.id })
                  }
                />
              ))}
            </ChoiceRow>
          </fieldset>
        ) : null}
        <fieldset>
          <legend>Et pour le sucre ?</legend>
          <div className="composer-sugar-options">
            {SUGARS.map((sugar) => (
              <button
                className="composer-sugar-option"
                type="button"
                key={sugar.id}
                aria-pressed={draft.sugar === sugar.id}
                onClick={() =>
                  onPatch({ sugar: draft.sugar === sugar.id ? null : sugar.id })
                }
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
          Voir le récapitulatif <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </>
  );
}

function RecapStep({
  draft,
  error,
  onPatch,
  onSubmit,
}: Pick<ComposerStepsProps, 'draft' | 'error' | 'onPatch' | 'onSubmit'>) {
  const free = tasteTerms(draft.tastes);
  const nuance = NUANCES.find(({ id }) => id === draft.q1);
  const fruits = effectiveFruits(draft.fruits, draft.q1).map((id) =>
    id === 'mangue' && nuance
      ? `Mangue ${nuance.title.toLowerCase()}`
      : fruitLabel(id),
  );
  const fields: { label: string; text?: string }[] = [
    { label: 'Produit', text: productLabel(draft.product) },
    { label: 'Goût', text: [...fruits, ...free].join(', ') },
    {
      label: 'Sucre',
      text: SUGARS.find(({ id }) => id === draft.sugar)?.label,
    },
  ];
  if (draft.product === 'yaourt')
    fields.push({
      label: 'Texture',
      text: TEXTURES.find(({ id }) => id === draft.q2)?.title,
    });
  const envie = envieFor(draft.envie);
  if (envie) fields.push({ label: 'Envie', text: envie.title });

  return (
    <form
      className="composer-recap-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <dl className="composer-recap-profile">
        {fields.map(({ label, text }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text || 'À préciser'}</dd>
          </div>
        ))}
      </dl>
      <div className="composer-recap-field">
        <label className="sr-only" htmlFor="composer-description">
          Votre produit et le goût recherché
        </label>
        <textarea
          id="composer-description"
          rows={2}
          maxLength={500}
          value={draft.desc}
          onChange={(event) => onPatch({ desc: event.target.value })}
          aria-describedby="composer-description-hint"
        />
        <p className="composer-dock-hint" id="composer-description-hint">
          Vous pouvez ajouter une contrainte, par exemple sans colorant ou bio.
          Pour modifier vos choix, utilisez Retour.
        </p>
        {error ? (
          <p className="composer-dock-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="composer-dock-actions">
        <button className="composer-primary" type="submit">
          Trouver mes arômes <ArrowRight size={18} aria-hidden />
        </button>
        <p className="composer-privacy-note">
          <LockKeyhole size={17} aria-hidden /> Votre description sert à vous
          proposer des arômes.
        </p>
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
  onSubmit,
}: ComposerStepsProps) {
  const advanceTimer = useRef<number | null>(null);
  const cancelAdvance = () => {
    if (advanceTimer.current !== null)
      window.clearTimeout(advanceTimer.current);
  };

  useEffect(
    () => () => {
      if (advanceTimer.current !== null)
        window.clearTimeout(advanceTimer.current);
    },
    [step],
  );

  function chooseAndAdvance(patch?: Patch) {
    cancelAdvance();
    if (!patch) {
      onNext();
      return;
    }
    onPatch(patch);
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : 680;
    advanceTimer.current = window.setTimeout(() => onNext(patch), delay);
  }

  const stepActions: StepProps = { draft, onPatch, onNext };
  let content: ReactNode;
  switch (step) {
    case 'produit':
      content = <ProductStep draft={draft} onNext={chooseAndAdvance} />;
      break;
    case 'envie':
      content = <EnvieStep {...stepActions} />;
      break;
    case 'gout':
      content = <TasteStep {...stepActions} />;
      break;
    case 'nuance':
      content = <NuanceStep draft={draft} onNext={chooseAndAdvance} />;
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
        <div className="composer-step-back">
          {step !== 'produit' ? (
            <button
              type="button"
              className="composer-back"
              onClick={() => {
                cancelAdvance();
                onBack();
              }}
            >
              <ArrowLeft size={17} aria-hidden /> Retour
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
