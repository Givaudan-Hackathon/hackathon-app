import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ArrowLeft, ArrowRight, Check, Info, Mail, Pencil } from 'lucide-react';
import type {
  ParcoursResponse,
  ParcoursRequestProfile,
} from '../../../../api/src/contracts/parcours.ts';
import { contactSchema } from '../../services/request-service.ts';
import {
  IngredientImage,
  resolveIngredient,
} from '../recommendations/IngredientImage.tsx';
import { envieLabel, fruitLabel, productLabel } from './catalog.ts';
import { recommendationHue } from './composer-theme.ts';
import type {
  ComposerContact,
  ComposerDraft,
  ComposerProject,
  ComposerStep,
  OutcomeStep,
  RecapField,
} from './composer-types.ts';
import './composer-outcome.css';

type Recommendation = ParcoursResponse['aromes'][number];

const projectQuestions = [
  {
    key: 'stage',
    title: 'Où en êtes-vous ?',
    options: [
      ['test', 'Je teste une recette', 'Je teste une recette'],
      ['lancement', 'Je prépare un lancement', 'Je prépare un lancement'],
      ['production', 'Je produis déjà', 'Je produis déjà'],
    ],
  },
  {
    key: 'volume',
    title: 'Quelle quantité de produit fini prévoyez-vous par mois ?',
    options: [
      [
        'moins500',
        'Moins de 500 kg',
        'Moins de 500 kg de produit fini par mois',
      ],
      ['500a5t', '500 kg à 5 t', '500 kg à 5 t de produit fini par mois'],
      ['plus5t', 'Plus de 5 t', 'Plus de 5 t de produit fini par mois'],
      [
        'nsp',
        'Je ne sais pas encore',
        'Quantité par mois : je ne sais pas encore',
      ],
    ],
  },
  {
    key: 'budget',
    title: 'Quel budget prévoyez-vous pour l’arôme, par mois ?',
    options: [
      ['moins200', 'Moins de 200 €', 'Budget arôme : moins de 200 € par mois'],
      ['200a300', '200 à 300 €', 'Budget arôme : 200 à 300 € par mois'],
      ['300a400', '300 à 400 €', 'Budget arôme : 300 à 400 € par mois'],
      ['400a500', '400 à 500 €', 'Budget arôme : 400 à 500 € par mois'],
      ['500a1000', '500 à 1 000 €', 'Budget arôme : 500 à 1 000 € par mois'],
      [
        'plus1000',
        'Plus de 1 000 €',
        'Budget arôme : plus de 1 000 € par mois',
      ],
      ['nsp', 'Je ne sais pas encore', 'Budget arôme : je ne sais pas encore'],
    ],
  },
] as const;

const contactFields = [
  {
    key: 'name',
    label: 'Prénom et nom',
    autoComplete: 'name',
    type: 'text',
    maxLength: 120,
    required: true,
  },
  {
    key: 'company',
    label: 'Société',
    autoComplete: 'organization',
    type: 'text',
    maxLength: 160,
    required: true,
  },
  {
    key: 'email',
    label: 'E-mail',
    autoComplete: 'email',
    type: 'email',
    maxLength: 254,
    required: true,
  },
  {
    key: 'phone',
    label: 'Téléphone',
    autoComplete: 'tel',
    type: 'tel',
    maxLength: 30,
    required: false,
  },
] as const;

const demoContactSchema = contactSchema.pick({
  name: true,
  company: true,
  email: true,
  phone: true,
});
const frenchList = new Intl.ListFormat('fr');
const scoreLabels = ['Fruité', 'Sucré', 'Acidulé'] as const;

const featuredTastePhrases = new Map([
  ['mangue', 'à la mangue'],
  ['fruit de la passion', 'au fruit de la passion'],
]);

function recommendationTitle(response: ParcoursResponse, product: string) {
  const notes = response.compris.aromes
    .map((arome) => fruitLabel(arome).toLocaleLowerCase('fr'))
    .filter(Boolean);
  const title = `Découvrez ${response.aromes.length} arômes pour votre ${product}`;
  if (!notes.length) return title;
  const tastePhrases = notes.flatMap(
    (note) => featuredTastePhrases.get(note) ?? [],
  );
  return tastePhrases.length === notes.length
    ? `${title} ${frenchList.format(tastePhrases)}`
    : `${title}, saveur ${frenchList.format(notes)}`;
}

const ignoredFieldLabels = {
  fruits: 'certains goûts sélectionnés',
  q1: 'la nuance gustative',
  q2: 'la texture',
  sugar: 'le niveau de sucre',
  desc: 'les contraintes supplémentaires',
  tastes: 'les goûts saisis librement',
} as const;

function ResultSource({
  response,
  demoGuideShown,
}: {
  response: ParcoursResponse;
  demoGuideShown: boolean;
}) {
  const cache = response.cache;
  if (response.provenance === 'direct') {
    return (
      <p className="composer-result-source">
        <Info size={16} aria-hidden="true" />
        Recommandations calculées pour cette recherche.
      </p>
    );
  }
  if (response.provenance !== 'cache' || !cache) return null;

  if (cache.statut === 'exact') {
    return (
      <p className="composer-result-source">
        <Info size={16} aria-hidden="true" />
        Recommandations précalculées correspondant à vos choix.
      </p>
    );
  }

  // Sur l'écran Choisir, le titre est construit à partir des goûts
  // effectivement compris. Le statut reste disponible dans la réponse,
  // sans répéter le long avertissement déjà expliqué au début du parcours.
  if (cache.statut === 'partiel' && !response.sans_resultat) {
    return (
      <p className="composer-result-source">
        <Info size={16} aria-hidden="true" />
        Recommandations précalculées.
      </p>
    );
  }

  const coveredTastes = frenchList.format(
    response.compris.aromes.map(fruitLabel).filter(Boolean),
  );
  return (
    <aside
      className="composer-result-source composer-result-source--notice"
      aria-label="Origine des recommandations"
    >
      <Info size={20} aria-hidden="true" />
      <div>
        {cache.statut === 'partiel' ? (
          <>
            <strong>Correspondance partielle · réponses précalculées</strong>
            <p>
              Le résultat concerne une partie de votre composition, pas
              l’ensemble de vos choix.
            </p>
            {coveredTastes && <p>Goûts pris en compte : {coveredTastes}.</p>}
            {cache.champs_ignores.length > 0 && (
              <p>
                Éléments non pris en compte :{' '}
                {frenchList.format(
                  cache.champs_ignores.map(
                    (field) => ignoredFieldLabels[field],
                  ),
                )}
                .
              </p>
            )}
            <p>Vous pouvez modifier vos choix avant de poursuivre.</p>
          </>
        ) : (
          <>
            <strong>Demande non couverte par les réponses précalculées</strong>
            <p>
              Ce résultat ne permet pas de conclure sur les arômes disponibles
              sur le marché.
            </p>
          </>
        )}
        {!demoGuideShown && cache.choix_recommandes?.length ? (
          <div className="composer-cache-guide">
            <strong>Pour essayer le parcours complet :</strong>
            <ol>
              {cache.choix_recommandes.map((choice) => (
                <li key={choice}>{choice}</li>
              ))}
            </ol>
            <p>Revenez à la composition pour sélectionner ces choix.</p>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function recommendationVisual(recommendation: Recommendation) {
  const visuals = recommendation.aromes
    .slice(0, 2)
    .map((arome) => resolveIngredient(arome, []))
    .filter((ingredient): ingredient is string => ingredient !== null);
  const [main = null, supporting] = visuals;
  const mangoAndPassion =
    recommendation.aromes.length === 2 &&
    visuals.includes('mangue') &&
    visuals.includes('fruit-de-la-passion');
  const poster = mangoAndPassion
    ? '11-mangue-passion.jpg'
    : recommendation.aromes.length === 1 && main === 'mangue'
      ? '09-mangue-mure.jpg'
      : null;
  return {
    main,
    supporting,
    source: poster ? '/assets/composer/stills/' + poster : undefined,
  };
}

const priceNumber = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 2,
});
const euroNumber = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 2,
});

// Jeux d’illustration séparés du catalogue et des recommandations Data.
const demoPrices = {
  1: { price: 72, dosage: 0.25 },
  2: { price: 58, dosage: 0.22 },
  3: { price: 46, dosage: 0.2 },
} as const;

function RecommendationPrice({
  recommendation,
  yogurt,
}: {
  recommendation: Recommendation;
  yogurt: boolean;
}) {
  const dataPrice = recommendation.prix_euro_kg;
  const dataDosage = recommendation.dosage_pct;
  const hasData =
    recommendation.prix_dosage_statut === 'fictif' &&
    dataPrice != null &&
    dataDosage != null;
  const estimate = hasData
    ? { price: dataPrice, dosage: dataDosage }
    : demoPrices[recommendation.rang];
  const { price, dosage } = estimate;
  const costPerKg = (price * dosage) / 100;
  const costPerTon = costPerKg * 1000;
  if (!Number.isFinite(costPerTon)) return null;
  return (
    <div className="composer-recommendation-price">
      <p>Part de l’arôme dans votre prix de revient</p>
      {yogurt ? (
        <>
          <strong>
            ≈ {priceNumber.format(costPerKg * 12.5)} centimes{' '}
            <small>par pot de 125 g</small>
          </strong>
          <p>soit {euroNumber.format(costPerTon)} par tonne de yaourt</p>
        </>
      ) : (
        <strong>
          {euroNumber.format(costPerTon)}{' '}
          <small>par tonne de produit fini</small>
        </strong>
      )}
      <p className="composer-price-disclaimer">
        Arôme à {euroNumber.format(price)}/kg, dosé à{' '}
        {priceNumber.format(dosage)} % · chiffres fictifs
      </p>
      {!hasData && (
        <p className="composer-price-disclaimer">
          Simulation de démonstration · prix non contractuels.
        </p>
      )}
    </div>
  );
}

function recommendationName(recommendation: Recommendation) {
  return recommendation.nom_arome ?? recommendation.label;
}

function RecommendationCard({
  recommendation,
  selected,
  onSelect,
  yogurt,
  requestedProfile,
}: {
  recommendation: Recommendation;
  yogurt: boolean;
  requestedProfile?: ParcoursRequestProfile;
  selected: boolean;
  onSelect(): void;
}) {
  const id = useId();
  const { main, supporting, source } = recommendationVisual(recommendation);
  const profile =
    recommendation.profil_sur_5_statut === 'indisponible'
      ? null
      : recommendation.profil_sur_5;
  const hasComparison = Boolean(
    profile &&
    requestedProfile &&
    scoreLabels.some((label) => requestedProfile[label] != null),
  );
  const description = recommendation.description.trim();
  const explanation = recommendation.explication.trim();
  const describedBy = [id + '-proximity', description && id + '-description']
    .filter(Boolean)
    .join(' ');

  return (
    <article className="composer-recommendation">
      <input
        type="radio"
        name="composer-arome"
        value={recommendation.id}
        checked={selected}
        onChange={onSelect}
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy}
      />
      <div
        className="composer-recommendation-visual"
        data-art={
          source
            ? 'poster'
            : supporting
              ? 'association'
              : main
                ? 'ingredient'
                : 'none'
        }
      >
        <div className="composer-recommendation-images" aria-hidden="true">
          <IngredientImage
            ingredient={main}
            source={source}
            className="composer-recommendation-primary-image"
            decorative
            eager
            hideMissing
          />
          {!source && supporting && (
            <IngredientImage
              ingredient={supporting}
              className="composer-recommendation-secondary-image"
              decorative
              eager
              hideMissing
            />
          )}
        </div>
        <div className="composer-recommendation-badges">
          <span id={id + '-proximity'} data-solid={recommendation.rang === 1}>
            {recommendation.proximite}
          </span>
          <span data-solid={selected} aria-hidden="true">
            {selected ? (
              <>
                <Check size={16} aria-hidden="true" /> Sélectionné
              </>
            ) : (
              'Choisir'
            )}
          </span>
        </div>
      </div>
      <div className="composer-recommendation-content">
        <div className="composer-recommendation-intro">
          <h2 id={id + '-label'}>{recommendationName(recommendation)}</h2>
          {description && <p id={id + '-description'}>{description}</p>}
          {explanation && explanation !== description && (
            <div className="composer-recommendation-reason">
              <h3>Pourquoi cette piste ?</h3>
              <p>{explanation}</p>
            </div>
          )}
        </div>
        <div className="composer-recommendation-profile">
          {profile ? (
            <>
              <p>Profil de goût, de 1 à 5</p>
              {scoreLabels.map((label) => {
                const score = profile[label];
                const requested = requestedProfile?.[label];
                return (
                  <div className="composer-recommendation-score" key={label}>
                    <span>{label}</span>
                    <span
                      className="composer-recommendation-meter"
                      aria-hidden="true"
                    >
                      {[1, 2, 3, 4, 5].map((level) => (
                        <i key={level} data-on={level <= score} />
                      ))}
                      {requested != null && (
                        <b
                          className="composer-recommendation-demand"
                          data-demand-score={requested}
                          style={
                            { '--request-score': requested } as CSSProperties
                          }
                        />
                      )}
                    </span>
                    <span
                      aria-label={`${score} sur 5${requested != null ? `, votre demande : ${requested} sur 5` : ''}`}
                    >
                      {score}/5
                    </span>
                  </div>
                );
              })}
              <p className="composer-recommendation-scale-note">
                Profil indicatif · valeurs fictives
              </p>
              {hasComparison && (
                <p className="composer-recommendation-demand-note">
                  <i aria-hidden="true" /> Trait vertical : votre demande
                  (indicatif)
                </p>
              )}
            </>
          ) : (
            <p>Profil de goût à définir</p>
          )}
        </div>
        <RecommendationPrice recommendation={recommendation} yogurt={yogurt} />
      </div>
    </article>
  );
}

function OutcomeTop({
  onBack,
  label = 'Retour',
  part,
}: {
  onBack(): void;
  label?: string;
  part?: 1 | 2;
}) {
  return (
    <div className="composer-outcome-top">
      <button type="button" className="composer-back" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" /> {label}
      </button>
      {part && (
        <span className="composer-outcome-progress">
          Partie {part} sur 2 ·{' '}
          {part === 1 ? 'votre projet' : 'vos coordonnées'}
          <span aria-hidden="true" data-part={part} />
        </span>
      )}
    </div>
  );
}

type ComposerOutcomeProps = {
  step: OutcomeStep;
  draft: ComposerDraft;
  response: ParcoursResponse | null;
  demoGuideShown: boolean;
  selectedId: string | null;
  projectChoices: ComposerProject;
  contact: ComposerContact;
  onContactChange(key: keyof ComposerContact, value: string): void;
  onProjectChoice(key: keyof ComposerProject, value: string): void;
  onSelect(id: string): void;
  expert: boolean;
  onExpert(): void;
  onNavigate(step: ComposerStep): void;
  onEditField(field: RecapField): void;
  adjustment: string;
  onAdjustmentChange(value: string): void;
  onAdjust(description: string): void;
  onRestart(): void;
  composition: ReactNode;
  error: string | null;
};

export function ComposerOutcome({
  step,
  draft,
  response,
  demoGuideShown,
  selectedId,
  projectChoices,
  contact,
  onContactChange,
  onProjectChoice,
  onSelect,
  expert,
  onExpert,
  onNavigate,
  onEditField,
  adjustment,
  onAdjustmentChange,
  onAdjust,
  onRestart,
  composition,
  error,
}: ComposerOutcomeProps) {
  const formId = useId();
  const sampleHint = useRef<HTMLParagraphElement>(null);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const selected = response?.aromes.find((arome) => arome.id === selectedId);
  const product = productLabel(
    response?.compris.type_produit || draft.product || 'produit',
  ).toLocaleLowerCase('fr');
  const contactResult = contactSubmitted
    ? demoContactSchema.safeParse(contact)
    : null;
  const contactIssues =
    contactResult && !contactResult.success ? contactResult.error.issues : [];
  const allowedExtra = Math.max(
    0,
    500 - draft.desc.trim().length - Number(Boolean(draft.desc.trim())),
  );
  const projectSummary = projectQuestions.flatMap(({ key, options }) => {
    const option = options.find(([value]) => value === projectChoices[key]);
    return option ? [option[2]] : [];
  });

  function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setContactSubmitted(true);
    const result = demoContactSchema.safeParse(contact);
    if (!result.success) {
      const field = String(result.error.issues[0]?.path[0]);
      const input = event.currentTarget.elements.namedItem(field);
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }
    onNavigate('confirmation');
  }

  const selectedName = selected ? recommendationName(selected) : '';
  const title = expert
    ? 'Échange avec un expert'
    : selectedName || 'Votre composition';
  // Une réponse partielle décrit une demande différente : ne pas lui
  // attribuer de marqueur présenté comme le profil exact de l'utilisateur.
  const requestedProfile =
    response?.provenance === 'cache' && response.cache.statut !== 'exact'
      ? undefined
      : response?.profil_demande;
  const subtitle = `Pour votre ${product}`;
  const compositionStyle = {
    '--outcome-composition-hue': recommendationHue(
      draft,
      expert ? [] : (selected?.aromes ?? []),
      expert ? '' : selectedName,
    ),
  } as CSSProperties;
  const compositionDetails =
    !expert && selected
      ? 'Arôme ' + selectedName
      : frenchList.format(draft.fruits.map(fruitLabel));
  const caption = (
    <div className="composer-project-caption">
      <strong>
        {productLabel(draft.product || 'produit')}
        {draft.q2 === 'onctueux'
          ? ' onctueux'
          : draft.q2 === 'ferme'
            ? ' ferme'
            : ''}
      </strong>
      {compositionDetails && <span>{compositionDetails}</span>}
    </div>
  );

  if (step === 'choisir' && response && !response.sans_resultat) {
    const partial = response.cache?.statut === 'partiel';
    const compositionTastes = [
      ...draft.fruits.map(fruitLabel),
      draft.tastes.trim(),
    ].filter(Boolean);
    const edits: { label: string; field: RecapField }[] = [
      {
        label: productLabel(
          response.compris.type_produit || draft.product || 'produit',
        ),
        field: 'produit',
      },
      {
        label:
          (!partial &&
            frenchList.format(response.compris.aromes.map(fruitLabel))) ||
          frenchList.format(compositionTastes),
        field: 'gout',
      },
      ...(draft.q1 && draft.q1 !== 'nsp'
        ? [
            {
              label: {
                mure: 'Bien mûre et juteuse',
                acidulee: 'Vive et acidulée',
                exotique: 'Nuance exotique',
              }[draft.q1],
              field: 'nuance' as const,
            },
          ]
        : []),
      {
        label: draft.sugar
          ? {
              classique: 'Sucré comme d’habitude',
              peu: 'Peu sucré',
              sans: 'Sans sucre ajouté',
            }[draft.sugar]
          : 'Sucre à préciser',
        field: 'sucre',
      },
      ...(draft.q2
        ? [
            {
              label: draft.q2 === 'onctueux' ? 'Onctueux' : 'Ferme',
              field: 'texture' as const,
            },
          ]
        : []),
      ...(draft.envie
        ? [{ label: envieLabel(draft.envie), field: 'envie' as const }]
        : []),
    ];

    return (
      <section
        className="composer-wrap composer-outcome"
        aria-labelledby="composer-outcome-title"
      >
        <OutcomeTop onBack={() => onNavigate('recap')} />
        <h1
          className="composer-title"
          id="composer-outcome-title"
          tabIndex={-1}
        >
          {recommendationTitle(response, product)}
        </h1>
        <ResultSource response={response} demoGuideShown={demoGuideShown} />
        <fieldset
          className="composer-recommendation-grid"
          aria-labelledby="composer-outcome-title"
        >
          {response.aromes.map((recommendation) => (
            <RecommendationCard
              key={recommendation.id}
              recommendation={recommendation}
              requestedProfile={requestedProfile}
              yogurt={draft.product === 'yaourt'}
              selected={recommendation.id === selectedId}
              onSelect={() => onSelect(recommendation.id)}
            />
          ))}
        </fieldset>
        <aside
          className="composer-outcome-attribution"
          aria-label="Source des données"
        >
          <p>{response.attribution}</p>
          {!!response.remarques.length && (
            <details>
              <summary>À propos de ces recommandations</summary>
              <ul>
                {response.remarques.map((remark, index) => (
                  <li key={`${index}-${remark}`}>{remark}</li>
                ))}
              </ul>
            </details>
          )}
        </aside>
        <div className="composer-understood">
          <p>
            {partial
              ? 'Vos choix de composition (cliquez pour modifier)'
              : 'Ce que nous avons compris (cliquez pour modifier)'}
          </p>
          {edits
            .filter(({ label }) => label)
            .map(({ label, field }) => (
              <button
                type="button"
                key={field}
                onClick={() => onEditField(field)}
                aria-label={`Modifier ${label}`}
              >
                {label} <Pencil size={14} aria-hidden="true" />
              </button>
            ))}
        </div>
        <div className="composer-choose-actions">
          {!selected && (
            <p
              className="composer-choice-prompt"
              id="composer-sample-hint"
              ref={sampleHint}
            >
              <Info size={18} aria-hidden="true" /> Choisissez d’abord un arôme.
            </p>
          )}
          <div className="composer-outcome-actions">
            <button
              type="button"
              className="composer-primary"
              aria-disabled={selected ? undefined : true}
              aria-describedby={selected ? undefined : 'composer-sample-hint'}
              onClick={() => {
                if (selected) {
                  onNavigate('projet');
                } else if (
                  !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ) {
                  sampleHint.current?.animate(
                    [0, 6, -6, 0].map((x) => ({
                      transform: 'translateX(' + x + 'px)',
                    })),
                    { duration: 300 },
                  );
                }
              }}
            >
              {selected
                ? `Demander un échantillon de « ${selectedName} »`
                : 'Demander un échantillon'}
              {selected && <ArrowRight size={20} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="composer-secondary composer-outcome-quiet"
              onClick={() => onNavigate('ajuster')}
            >
              Aucun ne me convient
            </button>
          </div>
          <p className="composer-outcome-note">
            La demande d’échantillon est simulée pour la démonstration.
          </p>
        </div>
      </section>
    );
  }

  if (step === 'ajuster') {
    return (
      <section
        className="composer-wrap composer-outcome"
        aria-labelledby="composer-outcome-title"
      >
        <OutcomeTop
          label="Retour aux arômes"
          onBack={() => onNavigate('choisir')}
        />
        <form
          className="composer-outcome-narrow composer-outcome-form"
          onSubmit={(event) => {
            event.preventDefault();
            const extra = adjustment.trim();
            if (extra && extra.length <= allowedExtra) onAdjust(extra);
          }}
        >
          <div>
            <h1
              className="composer-title"
              id="composer-outcome-title"
              tabIndex={-1}
            >
              Dites-nous ce qui ne convient pas
            </h1>
            <p className="composer-outcome-lead">
              Ajoutez une contrainte à la recherche. Pour changer le produit,
              les goûts ou la texture, revenez au récapitulatif.
            </p>
            {response?.provenance === 'cache' && (
              <p className="composer-result-source">
                <Info size={16} aria-hidden="true" />
                <span>
                  Seules les demandes précalculées sont disponibles dans cette
                  démonstration. Une nouvelle contrainte peut ne pas être
                  couverte.
                </span>
              </p>
            )}
          </div>
          {error && (
            <p className="composer-outcome-error" role="alert">
              {error}
            </p>
          )}
          <div className="composer-outcome-field">
            <label htmlFor={`${formId}-adjust`}>Contrainte à ajouter</label>
            <textarea
              id={`${formId}-adjust`}
              value={adjustment}
              onChange={(event) => onAdjustmentChange(event.target.value)}
              maxLength={allowedExtra}
              disabled={allowedExtra === 0}
              rows={3}
              aria-describedby={`${formId}-adjust-hint`}
            />
            <p id={`${formId}-adjust-hint`} className="composer-outcome-note">
              {allowedExtra > 0
                ? 'Par exemple : je cherche un arôme sans colorant.'
                : 'La description a atteint sa longueur maximale.'}
            </p>
          </div>
          <div className="composer-outcome-actions">
            {allowedExtra > 0 ? (
              <button
                type="submit"
                className="composer-primary"
                disabled={
                  !adjustment.trim() || adjustment.trim().length > allowedExtra
                }
              >
                Relancer avec cette contrainte{' '}
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="composer-primary"
                onClick={() => onNavigate('recap')}
              >
                Modifier la description{' '}
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            )}
            {allowedExtra > 0 && (
              <button
                type="button"
                className="composer-secondary"
                onClick={() => onNavigate('recap')}
              >
                Modifier mes choix
              </button>
            )}
            <button type="button" className="composer-link" onClick={onExpert}>
              Parler de mon projet à un expert
            </button>
          </div>
        </form>
      </section>
    );
  }

  if (step === 'sans-resultat' || step === 'choisir') {
    const noMatch = response?.sans_resultat || step === 'sans-resultat';
    const cacheMiss = response?.cache?.statut === 'absent';
    const partial = response?.cache?.statut === 'partiel';
    return (
      <section
        className="composer-wrap composer-outcome composer-outcome-empty"
        data-cache-miss={cacheMiss || partial ? true : undefined}
        aria-labelledby="composer-outcome-title"
      >
        <div>
          <h1
            className="composer-title"
            id="composer-outcome-title"
            tabIndex={-1}
          >
            {cacheMiss
              ? 'Cette composition n’est pas encore couverte par la démonstration'
              : partial
                ? 'Aucune piste pour la partie de votre demande couverte'
                : noMatch
                  ? 'Nous n’avons pas encore d’arôme assez proche de votre projet'
                  : 'Les recommandations sont indisponibles'}
          </h1>
          <p className="composer-outcome-lead">
            {cacheMiss || partial
              ? 'Vous pouvez revenir au récapitulatif pour modifier vos choix ou préparer une demande de contact simulée avec un expert.'
              : noMatch
                ? 'Votre demande sort de notre sélection actuelle. Un expert Givaudan peut la regarder avec vous.'
                : 'Retournez au récapitulatif pour relancer la recherche.'}
          </p>
          {response && (
            <ResultSource response={response} demoGuideShown={demoGuideShown} />
          )}
          {response?.attribution && (
            <p className="composer-outcome-note">{response.attribution}</p>
          )}
          <div className="composer-outcome-actions">
            {noMatch && (
              <button
                type="button"
                className="composer-primary"
                onClick={onExpert}
              >
                Être contacté par un expert{' '}
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="composer-secondary"
              onClick={() => onNavigate('recap')}
            >
              {cacheMiss || partial
                ? 'Modifier mes choix'
                : 'Modifier mon produit'}
            </button>
          </div>
        </div>
        <div className="composer-empty-visual" aria-hidden="true">
          <img
            src="/assets/composer/stills/08-accueil-ingredients.jpg"
            width={928}
            height={1152}
            alt=""
          />
        </div>
      </section>
    );
  }

  if (step === 'projet') {
    const canContinue = projectSummary.length === projectQuestions.length;
    return (
      <section
        className="composer-wrap composer-outcome"
        aria-labelledby="composer-outcome-title"
      >
        <OutcomeTop
          label={expert ? 'Retour' : 'Changer d’arôme'}
          part={1}
          onBack={() =>
            onNavigate(
              expert
                ? response?.sans_resultat
                  ? 'sans-resultat'
                  : response
                    ? 'ajuster'
                    : 'recap'
                : 'choisir',
            )
          }
        />
        <div className="composer-project-layout">
          <div className="composer-outcome-form">
            <div>
              <h1
                className="composer-title"
                id="composer-outcome-title"
                tabIndex={-1}
              >
                Trois questions pour préparer votre demande
              </h1>
              <p className="composer-outcome-lead">
                Vos réponses aident l’expert Givaudan à vous répondre. Vous
                pourrez les préciser avec lui.
              </p>
            </div>
            {projectQuestions.map(({ key, title: question, options }) => (
              <fieldset key={key} className="composer-project-fieldset">
                <legend>{question}</legend>
                <div className="composer-project-options">
                  {options.map(([value, label]) => (
                    <label className="composer-project-option" key={value}>
                      <input
                        type="radio"
                        name={`${formId}-${key}`}
                        value={value}
                        checked={projectChoices[key] === value}
                        onChange={() => onProjectChoice(key, value)}
                      />
                      <span
                        className="composer-project-tick"
                        aria-hidden="true"
                      >
                        <Check size={14} />
                      </span>
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <aside
            className="composer-project-visual"
            style={compositionStyle}
            aria-label="Votre composition"
          >
            {caption}
            {composition}
          </aside>
        </div>
        <div className="composer-outcome-actions composer-project-actions">
          <button
            type="button"
            className="composer-primary"
            onClick={() => {
              if (canContinue) onNavigate('coordonnees');
            }}
            aria-disabled={canContinue ? undefined : true}
            aria-describedby={canContinue ? undefined : 'composer-project-hint'}
          >
            Continuer <ArrowRight size={20} aria-hidden="true" />
          </button>
          {!canContinue && (
            <span className="composer-project-hint" id="composer-project-hint">
              Répondez aux trois questions pour continuer.
            </span>
          )}
        </div>
      </section>
    );
  }

  if (step === 'coordonnees') {
    return (
      <section
        className="composer-wrap composer-outcome"
        aria-labelledby="composer-outcome-title"
      >
        <OutcomeTop part={2} onBack={() => onNavigate('projet')} />
        <h1
          className="composer-title"
          id="composer-outcome-title"
          tabIndex={-1}
        >
          {expert ? 'Demandez à être contacté' : 'Demandez votre échantillon'}
        </h1>
        <div className="composer-request-layout">
          <div>
            <section
              className="composer-request-summary"
              style={compositionStyle}
              aria-label="Récapitulatif de la demande"
            >
              <div className="composer-request-visual">
                <div className="composer-request-heading">
                  <h2>{title}</h2>
                  <p>{subtitle}</p>
                </div>
                <div className="composer-request-composition">
                  {composition}
                </div>
              </div>
              <div className="composer-request-details">
                <ul>
                  {projectSummary.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="composer-link"
                  onClick={() => onNavigate('projet')}
                >
                  Modifier
                </button>
              </div>
            </section>
            <div className="composer-request-next">
              <h2>Dans une demande réelle</h2>
              <ol>
                <li>
                  Un expert Givaudan échange avec vous sur le projet et les
                  quantités.
                </li>
                {!expert && (
                  <li>
                    S’il confirme l’envoi, il vous demande votre adresse de
                    livraison.
                  </li>
                )}
                {!expert && (
                  <li>Vous testez l’échantillon et partagez vos retours.</li>
                )}
              </ol>
            </div>
          </div>
          <form
            className="composer-outcome-form composer-contact-form"
            noValidate
            onSubmit={submitContact}
          >
            <p className="composer-outcome-note">
              Coordonnées fictives préremplies pour la démonstration. Vous
              pouvez les modifier.
            </p>
            {contactFields.map(
              ({ key, label, type, autoComplete, maxLength, required }) => {
                const fieldId = `${formId}-${key}`;
                const issue = contactIssues.find(
                  ({ path }) => path[0] === key,
                )?.message;
                const describedBy = [
                  key === 'phone' ? fieldId + '-hint' : '',
                  issue ? fieldId + '-error' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div className="composer-outcome-field" key={key}>
                    <label htmlFor={fieldId}>
                      {label}{' '}
                      <small>({required ? 'obligatoire' : 'facultatif'})</small>
                    </label>
                    <input
                      id={fieldId}
                      name={key}
                      type={type}
                      autoComplete={autoComplete}
                      value={contact[key]}
                      maxLength={maxLength}
                      required={required}
                      onChange={(event) =>
                        onContactChange(key, event.target.value)
                      }
                      aria-invalid={Boolean(issue)}
                      aria-describedby={describedBy || undefined}
                    />
                    {key === 'phone' && (
                      <p
                        id={fieldId + '-hint'}
                        className="composer-outcome-note"
                      >
                        Dans une demande réelle, ce numéro permet à l’expert de
                        vous joindre.
                      </p>
                    )}
                    {issue && (
                      <p
                        className="composer-outcome-error"
                        id={`${fieldId}-error`}
                        role="alert"
                      >
                        {issue}
                      </p>
                    )}
                  </div>
                );
              },
            )}
            <div className="composer-outcome-actions composer-contact-actions">
              <button type="submit" className="composer-primary">
                Simuler ma demande <ArrowRight size={20} aria-hidden="true" />
              </button>
              <p className="composer-outcome-note">
                Aucun message ne sera envoyé.
              </p>
            </div>
          </form>
        </div>
      </section>
    );
  }

  const selectedVisual =
    !expert && selected ? recommendationVisual(selected) : null;
  const thumbnail = selectedVisual
    ? selectedVisual.main
    : (draft.fruits
        .map((fruit) => resolveIngredient(fruit, []))
        .find(Boolean) ?? null);

  return (
    <section
      className="composer-wrap composer-outcome composer-outcome-done"
      aria-labelledby="composer-outcome-title"
    >
      <div className="composer-done-visual">
        <div className="composer-done-stage" style={compositionStyle}>
          {caption}
          {composition}
        </div>
        <span className="composer-done-check" aria-hidden="true">
          <Check size={46} strokeWidth={3} />
        </span>
      </div>
      <h1 className="composer-title" id="composer-outcome-title" tabIndex={-1}>
        Demande simulée
      </h1>
      <p className="composer-done-contact">
        <span aria-hidden="true">
          <Mail size={24} />
        </span>
        Dans une demande réelle, un expert Givaudan vous contacte par e-mail
        pour parler de votre projet.
      </p>
      <div className="composer-done-summary" style={compositionStyle}>
        {thumbnail && (
          <div
            className="composer-done-thumbnail"
            data-pair={Boolean(selectedVisual?.supporting)}
          >
            <IngredientImage ingredient={thumbnail} decorative hideMissing />
            {selectedVisual?.supporting && (
              <IngredientImage
                ingredient={selectedVisual.supporting}
                decorative
                hideMissing
              />
            )}
          </div>
        )}
        <div>
          <strong>{title}</strong>
          <p>{subtitle}</p>
        </div>
      </div>
      <p className="composer-outcome-note">
        Aucun message ni échantillon n’a été envoyé par cette démonstration.
      </p>
      <div className="composer-outcome-actions">
        <button
          type="button"
          className="composer-secondary"
          onClick={onRestart}
        >
          Faire une nouvelle recherche
        </button>
        <a
          className="composer-link"
          href="https://www.givaudan.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          Revenir au site Givaudan
        </a>
      </div>
    </section>
  );
}
