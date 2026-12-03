import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { parcoursResponseSchema } from '../contracts/parcours.js';
import { DatabaseModule, PG_POOL } from '../database/database.module.js';
import { ErrorFilter } from '../shared/error.filter.js';
import { ParcoursModule } from './parcours.module.js';

const choix = {
  product: 'yaourt',
  fruits: ['mangue', 'fruit-de-la-passion'],
  q1: 'mure',
  q2: 'onctueux',
};

const reponseData = {
  compris: {
    type_produit: 'yaourt',
    aromes: ['mangue', 'fruit de la passion'],
    contraintes: [],
  },
  nb_produits_etudies: 23,
  aromes: [
    [
      'mangue+fruit-de-la-passion',
      'Mangue + fruit de la passion',
      'Très proche',
    ],
    ['mangue', 'Mangue', 'Proche'],
    ['mangue+vanille', 'Mangue + vanille', 'Alternative'],
  ].map(([id, label, proximite], index) => ({
    id,
    rang: index + 1,
    label,
    aromes: ['mangue'],
    proximite,
    description: 'Un profil fruité.',
    explication: 'Piste issue de l’étude de marché.',
    profil_sur_5: { Fruité: 4, Sucré: 3, Acidulé: 2 },
    usage: 'Convient aux produits laitiers.',
    references: ['DEMO-025'],
    sans_reference: [],
    nb_produits_marche: 2,
  })),
  sans_resultat: false,
  remarques: [],
  version_modele: 'v2.3.0-parcours',
  attribution: 'Données ODbL.',
  champ_data_additionnel: true,
};

const reponseV24 = {
  ...reponseData,
  version_modele: 'v2.4.0-parcours',
  profil_demande: { Fruité: 4, Sucré: null, Acidulé: 2 },
  profil_demande_statut: 'indicatif',
  reperes_marche: {
    type_produit: 'yaourt',
    categorie: ['desserts_aromatises'],
    nb_produits_du_type: 1047,
    nb_produits_etudies: 23,
    aromes_observes: [{ arome: 'mangue', nb_produits: 8 }],
    arome_principal: { arome: 'mangue', nb_produits_du_type: 30 },
    provenance: {
      source: 'Open Food Facts',
      licence: 'ODbL',
      export: 'catalogue',
      revision: '99d3492',
      date: '2026-11-10',
      nb_produits_catalogue: 8943,
      catalogue_utilise: 'complet',
      nb_produits_catalogue_utilise: 8943,
    },
  },
  aromes: reponseData.aromes.map((arome, i) => ({
    ...arome,
    nom_arome: [
      'Mangue Alphonso + Fruit de la passion',
      'Mangue Alphonso',
      'Mangue Alphonso + Vanille',
    ][i],
    conseil_utilisation: 'Dosage à définir avec un aromaticien Givaudan.',
    conseil_detail: null,
    profil_sur_5_statut: 'fictif',
    prix_euro_kg: null,
    dosage_pct: null,
    prix_dosage_statut: 'indisponible',
  })),
};

describe('POST /api/parcours', () => {
  let app: INestApplication;
  const query = vi.fn();
  const version = 'parcours-2026-12-01-v2.3.0';
  const manifest = { version_modele: reponseData.version_modele };

  function row(
    cache_key: string,
    demande: object,
    reponse: object = reponseData,
  ) {
    return { manifest, cache_key, demande, reponse };
  }

  function publicMode(rows: unknown[] = []) {
    vi.stubEnv('APP_MODE', 'public-demo');
    vi.stubEnv('PARCOURS_CACHE_VERSION', version);
    query.mockResolvedValue({ rows });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [DatabaseModule, ParcoursModule],
    })
      .overrideProvider(PG_POOL)
      .useValue({ query })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new ErrorFilter());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    query.mockReset();
    vi.stubEnv('PARCOURS_CACHE_VERSION', undefined);
    vi.stubEnv('APP_MODE', 'development');
    vi.stubEnv('DATA_API_BASE_URL', 'http://data/');
    vi.stubEnv('DATA_API_SECRET', 'a'.repeat(64));
    vi.stubEnv('DATA_API_TIMEOUT_MS', '30000');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('indique le mode direct sans appeler le cache ou Python', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await request(app.getHttpServer())
      .get('/api/parcours/config')
      .expect(200, { mode: 'direct' });
    expect(query).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fournit uniquement le guide du manifeste actif en mode public', async () => {
    const choices = ['Yaourt', 'Exotique', 'Mangue puis fruit de la passion'];
    const fetchMock = publicMode([
      {
        manifest: {
          ...manifest,
          parcours_recommande: { cle: 'secret-interne', choix: choices },
        },
        demande: choix,
      },
    ]);
    await request(app.getHttpServer()).get('/api/parcours/config').expect(200, {
      mode: 'cache',
      choix_recommandes: choices,
      fruits_recommandes: choix.fruits,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE v.version = $1'),
      [version],
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ne propose pas de goûts si aucun guide n’est défini dans le cache', async () => {
    publicMode([{ manifest, demande: null }]);
    await request(app.getHttpServer())
      .get('/api/parcours/config')
      .expect(200, { mode: 'cache' });
  });

  it('refuse un guide dont la demande précalculée est absente', async () => {
    publicMode([
      {
        manifest: {
          ...manifest,
          parcours_recommande: { cle: 'missing', choix: ['Yaourt'] },
        },
        demande: null,
      },
    ]);
    await request(app.getHttpServer()).get('/api/parcours/config').expect(502);
  });

  it('retourne 503 si le manifeste actif est absent', async () => {
    publicMode();
    await request(app.getHttpServer()).get('/api/parcours/config').expect(503);
  });

  it('conserve les prix fictifs valides et les valeurs indisponibles', async () => {
    const data = {
      ...reponseData,
      aromes: reponseData.aromes.map((arome, index) => ({
        ...arome,
        prix_euro_kg: index === 0 ? 72 : null,
        dosage_pct: index === 0 ? 0.25 : null,
        prix_dosage_statut: index === 0 ? 'fictif' : 'indisponible',
      })),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)));
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200, { ...data, provenance: 'direct' });
  });

  it('valide et conserve les champs V2.4 en mode direct', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json(reponseV24)),
    );
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200, {
        ...reponseV24,
        provenance: 'direct',
      });
  });

  it('valide et conserve les champs V2.4 issus du cache exact', async () => {
    const fetchMock = publicMode([
      {
        ...row('yaourt|mangue|fruit-de-la-passion|-', choix, reponseV24),
        manifest: { version_modele: reponseV24.version_modele },
      },
    ]);
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200, {
        ...reponseV24,
        provenance: 'cache',
        cache: { statut: 'exact', version, champs_ignores: [] },
      });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuse un score de demande V2.4 hors de l’échelle', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          ...reponseV24,
          profil_demande: { Fruité: 6, Sucré: null, Acidulé: 2 },
        }),
      ),
    );
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(502);
  });

  it('relaie les choix structurés mais écarte les champs supplémentaires', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(reponseData));
    vi.stubGlobal('fetch', fetchMock);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({
        ...choix,
        contact: { email: 'demo@example.test' },
        envie: 'exotique',
      })
      .expect(200, { ...reponseData, provenance: 'direct' });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://data/parcours',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(choix) }),
    );
  });

  it('laisse passer une saisie libre et une réponse sans résultat', async () => {
    const data = {
      ...reponseData,
      compris: { type_produit: null, aromes: ['aronia'], contraintes: [] },
      aromes: reponseData.aromes.map((arome) => ({
        ...arome,
        profil_sur_5: null,
        references: [],
        sans_reference: ['aronia'],
      })),
      sans_resultat: true,
    };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(data));
    vi.stubGlobal('fetch', fetchMock);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({ product: 'une sauce', tastes: 'aronia' })
      .expect(200, { ...data, provenance: 'direct' });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://data/parcours',
      expect.objectContaining({
        body: JSON.stringify({
          product: 'une sauce',
          fruits: [],
          tastes: 'aronia',
        }),
      }),
    );
  });

  it('rejette une demande sans goût avant tout appel à Data', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({ product: 'yaourt', fruits: [' '], tastes: null })
      .expect(422);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('est indisponible en mode public sans version active, sans contacter Data', async () => {
    vi.stubEnv('APP_MODE', 'public-demo');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(503);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    [400, 422],
    [422, 422],
    [404, 502],
    [401, 503],
    [403, 503],
    [429, 503],
    [500, 503],
    [504, 504],
  ])('traduit le statut Data %i en %i', async (upstream, expected) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('erreur', { status: upstream })),
    );
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(expected);
  });

  it.each([
    [],
    [...reponseData.aromes].reverse(),
    reponseData.aromes.map((arome) => ({ ...arome, id: 'mangue' })),
  ])(
    'refuse des recommandations inexploitables pour la sélection : %j',
    async (aromes) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(Response.json({ ...reponseData, aromes })),
      );
      await request(app.getHttpServer())
        .post('/api/parcours')
        .send(choix)
        .expect(502);
    },
  );

  it('traduit un délai dépassé pendant la lecture du corps en 504', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw Object.assign(new Error(), { name: 'AbortError' });
        },
      }),
    );
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(504);
  });

  it('garde la provenance directe côté serveur et ne lit pas PostgreSQL en local', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          ...reponseData,
          provenance: 'cache',
          cache: { statut: 'absent' },
        }),
      ),
    );
    const response = await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200, { ...reponseData, provenance: 'direct' });

    expect(query).not.toHaveBeenCalled();
    expect(parcoursResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('sert la réponse exacte versionnée sans appeler Data, quel que soit l’ordre SQL', async () => {
    const demande = { ...choix, desc: 'Un yaourt fruité', sugar: 'peu' };
    const fetchMock = publicMode([
      row('yaourt|mangue|-|peu', {
        product: 'yaourt',
        fruits: ['mangue'],
        sugar: 'peu',
      }),
      row('yaourt|mangue|fruit-de-la-passion|peu', demande),
    ]);

    const response = await request(app.getHttpServer())
      .post('/api/parcours')
      .send(demande)
      .expect(200, {
        ...reponseData,
        provenance: 'cache',
        cache: { version, statut: 'exact', champs_ignores: [] },
      });

    expect(query).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE v.version = $1'),
      [
        version,
        ['yaourt|mangue|fruit-de-la-passion|peu', 'yaourt|mangue|-|peu'],
      ],
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(parcoursResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('signale un aperçu sur le premier fruit et les nuances réellement omises', async () => {
    const responseCache = {
      ...reponseData,
      compris: { ...reponseData.compris, aromes: ['mangue'] },
    };
    const fetchMock = publicMode([
      row(
        'yaourt|mangue|-|-',
        { product: 'yaourt', fruits: ['mangue'] },
        responseCache,
      ),
    ]);

    const response = await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200, {
        ...responseCache,
        provenance: 'cache',
        cache: {
          version,
          statut: 'partiel',
          champs_ignores: ['fruits', 'q1', 'q2'],
        },
      });

    expect(query).toHaveBeenCalledWith(expect.any(String), [
      version,
      [
        'yaourt|mangue|fruit-de-la-passion|-',
        'yaourt|mangue|fruit-de-la-passion|classique',
        'yaourt|mangue|-|-',
        'yaourt|mangue|-|classique',
      ],
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(parcoursResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('préserve la contrainte de sucre lors d’un repli sur le premier fruit', async () => {
    publicMode([
      row('yaourt|mangue|-|sans', {
        product: 'yaourt',
        fruits: ['mangue'],
        sugar: 'sans',
      }),
    ]);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({ ...choix, sugar: 'sans' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.cache).toEqual({
          version,
          statut: 'partiel',
          champs_ignores: ['fruits', 'q1', 'q2'],
        });
      });
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      version,
      ['yaourt|mangue|fruit-de-la-passion|sans', 'yaourt|mangue|-|sans'],
    ]);
  });

  it('utilise le premier fruit plutôt qu’une association incomplète de deux fruits', async () => {
    publicMode([
      row('yaourt|mangue|fruit-de-la-passion|-', choix),
      row('yaourt|mangue|-|-', { product: 'yaourt', fruits: ['mangue'] }),
    ]);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({ ...choix, fruits: [...choix.fruits, 'coco'] })
      .expect(200)
      .expect(({ body }) => {
        expect(body.cache.champs_ignores).toEqual(['fruits', 'q1', 'q2']);
      });
  });

  it.each([
    { desc: 'sans colorants' },
    { tastes: 'vanille' },
    { sugar: 'sans' },
    { sugar: 'peu' },
  ])(
    'ne supprime aucune contrainte ou aucun texte libre : %j',
    async (constraint) => {
      const fetchMock = publicMode([
        row('yaourt|mangue|-|-', { product: 'yaourt', fruits: ['mangue'] }),
      ]);
      const response = await request(app.getHttpServer())
        .post('/api/parcours')
        .send({ ...choix, ...constraint })
        .expect(200);

      expect(response.body.cache).toEqual({
        version,
        statut: 'absent',
        champs_ignores: [],
      });
      expect(response.body.aromes).toEqual([]);
      expect(response.body.sans_resultat).toBe(true);
      expect(response.body.nb_produits_etudies).toBe(0);
      expect(response.body.remarques.length).toBeGreaterThan(0);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(parcoursResponseSchema.safeParse(response.body).success).toBe(
        true,
      );
    },
  );

  it('refuse une nuance incompatible plutôt que de réutiliser la même clé', async () => {
    publicMode([
      row('yaourt|mangue|fruit-de-la-passion|-', { ...choix, q1: 'acidulee' }),
    ]);
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(200)
      .expect(({ body }) => expect(body.cache.statut).toBe('absent'));
  });

  it.each(['exact', 'partiel', 'absent'] as const)(
    'propose le pilote uniquement si la réponse du cache est %s',
    async (statut) => {
      const choix_recommandes = ['Yaourt', 'Exotique', 'Mangue puis passion'];
      const guideManifest = {
        ...manifest,
        parcours_recommande: {
          cle: 'yaourt|mangue|fruit-de-la-passion|-',
          choix: choix_recommandes,
        },
      };
      const candidate =
        statut === 'exact'
          ? row('yaourt|mangue|fruit-de-la-passion|-', choix)
          : statut === 'partiel'
            ? row('yaourt|mangue|-|-', {
                product: 'yaourt',
                fruits: ['mangue'],
              })
            : { cache_key: null, demande: null, reponse: null };
      const fetchMock = publicMode([{ ...candidate, manifest: guideManifest }]);
      const response = await request(app.getHttpServer())
        .post('/api/parcours')
        .send(choix)
        .expect(200);
      expect(response.body.cache.statut).toBe(statut);
      if (statut === 'exact')
        expect(response.body.cache).not.toHaveProperty('choix_recommandes');
      else
        expect(response.body.cache.choix_recommandes).toEqual(
          choix_recommandes,
        );
      expect(parcoursResponseSchema.safeParse(response.body).success).toBe(
        true,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('distingue une demande hors cache d’une indisponibilité SQL', async () => {
    publicMode([{ manifest, cache_key: null, demande: null, reponse: null }]);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send({ product: 'une sauce', tastes: 'arôme floral' })
      .expect(200)
      .expect(({ body }) => expect(body.cache.statut).toBe('absent'));
    expect(query).toHaveBeenCalledWith(expect.any(String), [version, []]);

    query.mockRejectedValue(new Error('détail privé de PostgreSQL'));
    const response = await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(503);
    expect(response.body.error).not.toContain('détail privé');
  });

  it('renvoie 503 quand la version active est absente', async () => {
    const fetchMock = publicMode();
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { ...reponseData, aromes: [] },
    { ...reponseData, version_modele: 'autre-modèle' },
  ])('refuse une réponse stockée invalide ou incompatible', async (reponse) => {
    publicMode([row('yaourt|mangue|fruit-de-la-passion|-', choix, reponse)]);
    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(502);
  });

  it('n’autorise une réponse vide dans le contrat que si elle représente un cache absent', () => {
    const empty = {
      ...reponseData,
      aromes: [],
      sans_resultat: true,
      nb_produits_etudies: 0,
    };
    expect(parcoursResponseSchema.safeParse(empty).success).toBe(false);
    expect(
      parcoursResponseSchema.safeParse({ ...empty, provenance: 'direct' })
        .success,
    ).toBe(false);
    expect(
      parcoursResponseSchema.safeParse({
        ...empty,
        provenance: 'cache',
        cache: { statut: 'exact', version, champs_ignores: [] },
      }).success,
    ).toBe(false);
    expect(
      parcoursResponseSchema.safeParse({
        ...empty,
        provenance: 'cache',
        cache: { statut: 'absent', version, champs_ignores: [] },
      }).success,
    ).toBe(true);
  });
});
