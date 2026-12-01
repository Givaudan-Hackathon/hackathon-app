import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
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

describe('POST /api/parcours', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ParcoursModule],
    }).compile();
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
    vi.stubEnv('APP_MODE', 'development');
    vi.stubEnv('DATA_API_BASE_URL', 'http://fake-python/');
    vi.stubEnv('DATA_API_TIMEOUT_MS', '30000');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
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
      .expect(200, reponseData);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://fake-python/parcours',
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
      .expect(200, data);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://fake-python/parcours',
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

  it('est indisponible en mode public sans contacter Data', async () => {
    vi.stubEnv('APP_MODE', 'public-demo');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await request(app.getHttpServer())
      .post('/api/parcours')
      .send(choix)
      .expect(503);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, 422],
    [422, 422],
    [404, 502],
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
});
