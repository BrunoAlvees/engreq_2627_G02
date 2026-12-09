import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { CatalogueService } from '../src/domain/catalogue.js';
import { InMemoryCatalogueRepository } from '../src/repositories/inMemoryCatalogueRepository.js';
import { openAccess } from './openAccess.js';

// US1: "As a Producer I want to define the catalogue of products I produce, with name, short
// description, photo, reference price and delivery units. A product may be simple or composite."
// Each test is named after the acceptance criterion (AC) it covers: see
// _bmad-output/implementation-artifacts/us1-product-catalogue.md

const PHOTO = 'https://example.org/photo.jpg';

let app: ReturnType<typeof createApp>;
let producerId: string;
let typeId: string;

const post = (path: string, body: unknown) => request(app).post(path).send(body as object);

async function newProducer(name = 'BioGoods') {
  return (await post('/api/producers', { name })).body.id as string;
}

async function newProduct(pid: string, name = 'Potato', unit = 'KG') {
  const res = await post(`/api/producers/${pid}/products`, { name, description: 'Waxy potato', photoUrl: PHOTO, typeId, unit });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function newSimpleOffer(pid: string, productId: string, packaging = { amount: 1, unit: 'KG' }, cents = 180) {
  const res = await post(`/api/producers/${pid}/simple-offers`, { productId, packaging, referencePrice: { cents } });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

beforeEach(async () => {
  app = createApp({ authenticator: openAccess });
  producerId = await newProducer();
  const family = await post('/api/product-families', { name: 'Vegetables' });
  typeId = (await post('/api/product-types', { name: 'Tubers', familyId: family.body.id })).body.id;
});

describe('AC1 simple offer: a producer defines a simple product with packaging and reference price', () => {
  it('creates the product, then a simple offer, and both appear in the catalogue', async () => {
    const productId = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 500, unit: 'G' },
      referencePrice: { cents: 120 },
    });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/producers/${producerId}/simple-offers/${res.body.id}`);
    expect(res.body).toMatchObject({
      producerId,
      productId,
      packaging: { amount: 500, unit: 'G' },
      referencePrice: { cents: 120, currency: 'EUR' },
    });

    const catalogue = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(catalogue.status).toBe(200);
    expect(catalogue.body.simple).toHaveLength(1);
    expect(catalogue.body.simple[0].product).toMatchObject({ name: 'Potato', description: 'Waxy potato', photoUrl: PHOTO });
    expect(catalogue.body.simple[0].kind).toBe('simple');
  });

  it('lists in the catalogue a product that has no simple offer (e.g. one used only in baskets)', async () => {
    await newProduct(producerId, 'Potato');
    const catalogue = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(catalogue.body.simple).toHaveLength(0);
    expect(catalogue.body.products).toHaveLength(1);
    expect(catalogue.body.products[0]).toMatchObject({ name: 'Potato', unit: 'KG' });
  });
});

describe('AC2 composite offer: a producer defines a basket made of products with quantities', () => {
  it('creates a basket with name, description, photo, price and composition', async () => {
    const potato = await newProduct(producerId, 'Potato');
    const onion = await newProduct(producerId, 'Onion', 'UNIT');
    const res = await post(`/api/producers/${producerId}/baskets`, {
      name: 'Farm basket',
      description: 'Seasonal vegetables',
      photoUrl: PHOTO,
      referencePrice: { cents: 1600 },
      composition: [
        { productId: potato, quantity: { amount: 2, unit: 'KG' } },
        { productId: onion, quantity: { amount: 3, unit: 'UNIT' } },
      ],
    });
    expect(res.status).toBe(201);
    // each line is "product x quantity" (e.g. 2 kg of potato), not an offer
    expect(res.body.composition).toEqual([
      { productId: potato, quantity: { amount: 2, unit: 'KG' } },
      { productId: onion, quantity: { amount: 3, unit: 'UNIT' } },
    ]);

    const catalogue = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(catalogue.body.composite).toHaveLength(1);
    expect(catalogue.body.composite[0]).toMatchObject({ kind: 'composite', name: 'Farm basket' });
  });
});

describe('AC3 mandatory fields: name, description and photo are required', () => {
  it.each([
    ['name', { description: 'd', photoUrl: PHOTO }],
    ['description', { name: 'n', photoUrl: PHOTO }],
    ['photoUrl', { name: 'n', description: 'd' }],
  ])('rejects a product without %s', async (_field, body) => {
    const res = await post(`/api/producers/${producerId}/products`, { ...body, typeId, unit: 'KG' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_FIELD');
  });

  it('rejects a blank name and a photo that is not an http(s) URL', async () => {
    const blank = await post(`/api/producers/${producerId}/products`, { name: '   ', description: 'd', photoUrl: PHOTO, typeId, unit: 'KG' });
    expect(blank.status).toBe(422);
    const bad = await post(`/api/producers/${producerId}/products`, { name: 'n', description: 'd', photoUrl: 'ftp://x/y.jpg', typeId, unit: 'KG' });
    expect(bad.status).toBe(422);
  });

  it.each([
    ['description', { name: 'n', description: '  ', photoUrl: PHOTO }],
    ['photoUrl', { name: 'n', description: 'd', photoUrl: '  ' }],
  ])('rejects a product with a blank %s', async (_field, body) => {
    const res = await post(`/api/producers/${producerId}/products`, { ...body, typeId, unit: 'KG' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_FIELD');
  });

  it.each([
    ['name', { description: 'd', photoUrl: PHOTO }],
    ['description', { name: 'n', photoUrl: PHOTO }],
    ['photoUrl', { name: 'n', description: 'd' }],
    ['an http(s) photo', { name: 'n', description: 'd', photoUrl: 'ftp://x/y.jpg' }],
  ])('rejects a basket without %s', async (_field, body) => {
    const product = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/baskets`, {
      ...body,
      referencePrice: { cents: 1000 },
      composition: [{ productId: product, quantity: { amount: 1, unit: 'KG' } }],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_FIELD');
  });
});

describe('AC4 price and units: positive euro cents, positive quantity, known unit', () => {
  it.each([[0], [-5], [1.5], ['10']])('rejects the reference price %s', async (cents) => {
    const productId = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 1, unit: 'KG' },
      referencePrice: { cents },
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_PRICE');
  });

  it('rejects a quantity of zero and an unknown unit', async () => {
    const productId = await newProduct(producerId);
    const zero = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 0, unit: 'KG' },
      referencePrice: { cents: 100 },
    });
    expect(zero.body.error.code).toBe('INVALID_QUANTITY');
    const unknown = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 1, unit: 'BARREL' },
      referencePrice: { cents: 100 },
    });
    expect(unknown.body.error.code).toBe('INVALID_UNIT');
  });

  it.each([[0], [-5], [1.5], ['10'], [2_147_483_648]])('rejects the basket reference price %s', async (cents) => {
    const product = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/baskets`, {
      name: 'Farm basket',
      description: 'd',
      photoUrl: PHOTO,
      referencePrice: { cents },
      composition: [{ productId: product, quantity: { amount: 1, unit: 'KG' } }],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_PRICE');
  });

  it('rejects a price or a quantity the database cannot store (instead of rounding it or failing with 500)', async () => {
    const productId = await newProduct(producerId);
    const offer = (packaging: unknown, cents: number) =>
      post(`/api/producers/${producerId}/simple-offers`, { productId, packaging, referencePrice: { cents } });
    expect((await offer({ amount: 1, unit: 'KG' }, 2_147_483_648)).body.error.code).toBe('INVALID_PRICE');
    expect((await offer({ amount: 0.0004, unit: 'KG' }, 100)).body.error.code).toBe('INVALID_QUANTITY');
    expect((await offer({ amount: 1.2345, unit: 'KG' }, 100)).body.error.code).toBe('INVALID_QUANTITY');
    expect((await offer({ amount: 1_000_000_000, unit: 'KG' }, 100)).body.error.code).toBe('INVALID_QUANTITY');
    expect((await offer({ amount: 0.125, unit: 'KG' }, 2_147_483_647)).status).toBe(201);
  });

  it('requires a known base unit for a product', async () => {
    const res = await post(`/api/producers/${producerId}/products`, { name: 'n', description: 'd', photoUrl: PHOTO, typeId, unit: 'BARREL' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_UNIT');
  });
});

describe('AC5 basket composition: at least one line, no repeats, only the producer\'s own products', () => {
  const basket = (composition: unknown) => ({
    name: 'Farm basket',
    description: 'Seasonal vegetables',
    photoUrl: PHOTO,
    referencePrice: { cents: 1600 },
    composition,
  });

  it('rejects a basket with no composition', async () => {
    const res = await post(`/api/producers/${producerId}/baskets`, basket([]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('EMPTY_COMPOSITION');
  });

  it('rejects the same product twice in one basket', async () => {
    const product = await newProduct(producerId);
    const line = { productId: product, quantity: { amount: 1, unit: 'KG' } };
    const res = await post(`/api/producers/${producerId}/baskets`, basket([line, line]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('DUPLICATE_LINE');
  });

  it('rejects a product that does not exist', async () => {
    const res = await post(`/api/producers/${producerId}/baskets`, basket([{ productId: 'nope', quantity: { amount: 1, unit: 'KG' } }]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('UNKNOWN_PRODUCT');
  });

  it('rejects a composition that is missing or not a list, and a line without quantity', async () => {
    const product = await newProduct(producerId);
    expect((await post(`/api/producers/${producerId}/baskets`, basket(undefined))).body.error.code).toBe('EMPTY_COMPOSITION');
    expect((await post(`/api/producers/${producerId}/baskets`, basket({ productId: product }))).body.error.code).toBe('EMPTY_COMPOSITION');
    expect((await post(`/api/producers/${producerId}/baskets`, basket([{ productId: product }]))).body.error.code).toBe('INVALID_QUANTITY');
  });

  it('rejects a line in a unit other than the product\'s base unit', async () => {
    const product = await newProduct(producerId, 'Potato', 'KG');
    const res = await post(`/api/producers/${producerId}/baskets`, basket([{ productId: product, quantity: { amount: 3, unit: 'UNIT' } }]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('UNIT_MISMATCH');
  });

  it('rejects a line quantity of zero', async () => {
    const product = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/baskets`, basket([{ productId: product, quantity: { amount: 0, unit: 'KG' } }]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_QUANTITY');
  });
});

describe('AC6 each producer has its own catalogue (a basket belongs to one producer)', () => {
  it('does not let a producer sell, or put in a basket, another producer\'s product', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const otherProduct = await newProduct(other, 'Olive oil', 'L');
    await newSimpleOffer(other, otherProduct, { amount: 1, unit: 'L' }, 900);

    const sell = await post(`/api/producers/${producerId}/simple-offers`, {
      productId: otherProduct,
      packaging: { amount: 1, unit: 'L' },
      referencePrice: { cents: 900 },
    });
    expect(sell.status).toBe(422);
    expect(sell.body.error.code).toBe('UNKNOWN_PRODUCT');

    const basket = await post(`/api/producers/${producerId}/baskets`, {
      name: 'Mixed',
      description: 'd',
      photoUrl: PHOTO,
      referencePrice: { cents: 1000 },
      composition: [{ productId: otherProduct, quantity: { amount: 1, unit: 'L' } }],
    });
    expect(basket.status).toBe(422);
    expect(basket.body.error.code).toBe('UNKNOWN_PRODUCT');
  });

  it('lists only the producer\'s own products and offers', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const oil = await newProduct(other, 'Olive oil', 'L');
    await newSimpleOffer(other, oil, { amount: 1, unit: 'L' }, 900);
    await post(`/api/producers/${other}/baskets`, {
      name: 'Oil basket',
      description: 'd',
      photoUrl: PHOTO,
      referencePrice: { cents: 1000 },
      composition: [{ productId: oil, quantity: { amount: 1, unit: 'L' } }],
    });
    await newSimpleOffer(producerId, await newProduct(producerId));
    const mine = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(mine.body.simple).toHaveLength(1);
    expect(mine.body.simple[0].producerId).toBe(producerId);
    expect(mine.body.composite).toHaveLength(0);
    expect(mine.body.products).toHaveLength(1);
    const products = await request(app).get(`/api/producers/${producerId}/products`);
    expect(products.body.map((p: { name: string }) => p.name)).toEqual(['Potato']);
  });
});

describe('AC7 classification: a product has a type, a type belongs to a family', () => {
  it('rejects an unknown product type and an unknown family', async () => {
    const product = await post(`/api/producers/${producerId}/products`, {
      name: 'Potato',
      description: 'd',
      photoUrl: PHOTO,
      typeId: 'nope',
      unit: 'KG',
    });
    expect(product.status).toBe(422);
    expect(product.body.error.code).toBe('UNKNOWN_TYPE');
    const type = await post('/api/product-types', { name: 'Tubers', familyId: 'nope' });
    expect(type.status).toBe(422);
    expect(type.body.error.code).toBe('UNKNOWN_FAMILY');
  });

  it('lists families and types', async () => {
    const families = await request(app).get('/api/product-families');
    const types = await request(app).get('/api/product-types');
    expect(families.body).toHaveLength(1);
    expect(types.body[0]).toMatchObject({ name: 'Tubers', familyId: families.body[0].id });
  });
});

describe('AC8 REST behaviour: status codes', () => {
  it('returns 404 for an unknown producer on every catalogue resource', async () => {
    for (const path of ['products', 'simple-offers', 'baskets', 'catalogue']) {
      expect((await request(app).get(`/api/producers/unknown/${path}`)).status).toBe(404);
      expect((await post(`/api/producers/unknown/${path === 'catalogue' ? 'products' : path}`, { name: 'n' })).status).toBe(404);
    }
    for (const path of ['products', 'simple-offers', 'baskets']) {
      expect((await request(app).put(`/api/producers/unknown/${path}/x`).send({ name: 'n' })).status).toBe(404);
    }
    expect((await request(app).get('/api/producers/unknown')).status).toBe(404);
  });

  it('returns 201 with a Location that can be read back (200) for every created resource', async () => {
    const product = await newProduct(producerId);
    const created = [
      await post('/api/producers', { name: 'Quinta Nova' }),
      await post('/api/product-families', { name: 'Fruit' }),
      await post('/api/product-types', { name: 'Citrus', familyId: (await request(app).get('/api/product-families')).body[0].id }),
      await post(`/api/producers/${producerId}/products`, { name: 'Onion', description: 'd', photoUrl: PHOTO, typeId, unit: 'UNIT' }),
      await post(`/api/producers/${producerId}/simple-offers`, { productId: product, packaging: { amount: 1, unit: 'KG' }, referencePrice: { cents: 180 } }),
      await post(`/api/producers/${producerId}/baskets`, {
        name: 'Farm basket',
        description: 'd',
        photoUrl: PHOTO,
        referencePrice: { cents: 1600 },
        composition: [{ productId: product, quantity: { amount: 2, unit: 'KG' } }],
      }),
    ];
    for (const res of created) {
      expect(res.status).toBe(201);
      expect(res.headers.location).toMatch(new RegExp(`/${res.body.id}$`));
      const read = await request(app).get(res.headers.location);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(res.body);
    }
  });

  it('returns 404 when reading an unknown item or another producer\'s item', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const otherProduct = await newProduct(other, 'Olive oil', 'L');
    expect((await request(app).get(`/api/producers/${producerId}/products/${otherProduct}`)).status).toBe(404);
    for (const path of ['products', 'simple-offers', 'baskets']) {
      expect((await request(app).get(`/api/producers/${producerId}/${path}/nope`)).status).toBe(404);
    }
    expect((await request(app).get('/api/product-families/nope')).status).toBe(404);
    expect((await request(app).get('/api/product-types/nope')).status).toBe(404);
  });

  it('returns 400 for a malformed JSON body', async () => {
    const res = await request(app).post('/api/producers').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });

  it('requires a producer name', async () => {
    expect((await post('/api/producers', {})).status).toBe(422);
  });
});

describe('AC9 editing: a producer edits its products, simple offers and baskets', () => {
  it('edits a product and keeps its id', async () => {
    const productId = await newProduct(producerId);
    const res = await request(app)
      .put(`/api/producers/${producerId}/products/${productId}`)
      .send({ name: 'Red potato', description: 'Red-skinned potato', photoUrl: PHOTO, typeId, unit: 'KG' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: productId, name: 'Red potato', producerId });
    const list = await request(app).get(`/api/producers/${producerId}/products`);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].name).toBe('Red potato');
  });

  it('edits the packaging and reference price of a simple offer', async () => {
    const productId = await newProduct(producerId);
    const offerId = await newSimpleOffer(producerId, productId);
    const res = await request(app)
      .put(`/api/producers/${producerId}/simple-offers/${offerId}`)
      .send({ productId, packaging: { amount: 2, unit: 'KG' }, referencePrice: { cents: 300 } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: offerId, packaging: { amount: 2, unit: 'KG' }, referencePrice: { cents: 300 } });
  });

  it('replaces the composition of a basket', async () => {
    const potato = await newProduct(producerId, 'Potato');
    const onion = await newProduct(producerId, 'Onion', 'UNIT');
    const created = await post(`/api/producers/${producerId}/baskets`, {
      name: 'Farm basket',
      description: 'Seasonal vegetables',
      photoUrl: PHOTO,
      referencePrice: { cents: 1600 },
      composition: [{ productId: potato, quantity: { amount: 2, unit: 'KG' } }],
    });
    const res = await request(app)
      .put(`/api/producers/${producerId}/baskets/${created.body.id}`)
      .send({
        name: 'Farm basket XL',
        description: 'Seasonal vegetables',
        photoUrl: PHOTO,
        referencePrice: { cents: 2200 },
        composition: [{ productId: onion, quantity: { amount: 4, unit: 'UNIT' } }],
      });
    expect(res.status).toBe(200);
    expect(res.body.composition).toEqual([{ productId: onion, quantity: { amount: 4, unit: 'UNIT' } }]);
    const list = await request(app).get(`/api/producers/${producerId}/baskets`);
    expect(list.body[0]).toMatchObject({ name: 'Farm basket XL', referencePrice: { cents: 2200 } });
  });

  it('applies the same validation as creation', async () => {
    const productId = await newProduct(producerId);
    const res = await request(app)
      .put(`/api/producers/${producerId}/products/${productId}`)
      .send({ name: '', description: 'd', photoUrl: PHOTO, typeId, unit: 'KG' });
    expect(res.status).toBe(422);
  });

  it('does not let a producer edit another producer\'s item', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const otherProduct = await newProduct(other, 'Olive oil', 'L');
    const res = await request(app)
      .put(`/api/producers/${producerId}/products/${otherProduct}`)
      .send({ name: 'Mine now', description: 'd', photoUrl: PHOTO, typeId, unit: 'L' });
    expect(res.status).toBe(404);
  });

  it('does not let a producer edit another producer\'s simple offer or basket, and leaves them unchanged', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const oil = await newProduct(other, 'Olive oil', 'L');
    const otherOffer = await newSimpleOffer(other, oil, { amount: 1, unit: 'L' }, 900);
    const otherBasket = (
      await post(`/api/producers/${other}/baskets`, {
        name: 'Oil basket',
        description: 'd',
        photoUrl: PHOTO,
        referencePrice: { cents: 1000 },
        composition: [{ productId: oil, quantity: { amount: 1, unit: 'L' } }],
      })
    ).body.id as string;
    const mine = await newProduct(producerId);

    const offer = await request(app)
      .put(`/api/producers/${producerId}/simple-offers/${otherOffer}`)
      .send({ productId: mine, packaging: { amount: 1, unit: 'KG' }, referencePrice: { cents: 1 } });
    expect(offer.status).toBe(404);
    const basket = await request(app)
      .put(`/api/producers/${producerId}/baskets/${otherBasket}`)
      .send({
        name: 'Mine now',
        description: 'd',
        photoUrl: PHOTO,
        referencePrice: { cents: 1 },
        composition: [{ productId: mine, quantity: { amount: 1, unit: 'KG' } }],
      });
    expect(basket.status).toBe(404);

    const theirs = await request(app).get(`/api/producers/${other}/catalogue`);
    expect(theirs.body.simple[0]).toMatchObject({ id: otherOffer, productId: oil, referencePrice: { cents: 900 } });
    expect(theirs.body.composite[0]).toMatchObject({ id: otherBasket, name: 'Oil basket', referencePrice: { cents: 1000 } });
  });

  it('returns 404 when editing an item that does not exist', async () => {
    for (const path of ['products', 'simple-offers', 'baskets']) {
      expect((await request(app).put(`/api/producers/${producerId}/${path}/nope`).send({})).status).toBe(404);
    }
  });
});

// ---- 09/12 (Bruno): packaging type, photo upload, deleting ------------------------------------------------------

describe('AC10 packaging type: a simple offer may say how it is packed (bag, box...), its content stays a quantity', () => {
  it('stores "a 5 kg bag of potatoes" and lists it', async () => {
    const productId = await newProduct(producerId);
    const res = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 5, unit: 'KG' },
      packagingType: 'BAG',
      referencePrice: { cents: 450 },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ packaging: { amount: 5, unit: 'KG' }, packagingType: 'BAG' });
    const catalogue = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(catalogue.body.simple[0].packagingType).toBe('BAG');
  });

  it('is optional (sold loose) and refuses an unknown type', async () => {
    const productId = await newProduct(producerId);
    const loose = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 1, unit: 'KG' },
      referencePrice: { cents: 180 },
    });
    expect(loose.body.packagingType).toBeNull();
    const wrong = await post(`/api/producers/${producerId}/simple-offers`, {
      productId,
      packaging: { amount: 1, unit: 'KG' },
      packagingType: 'CRATE',
      referencePrice: { cents: 180 },
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('INVALID_PACKAGING');
  });
});

describe('AC13 packaging types: a list shared by all farms, which producers can add to (Bruno, 09/12)', () => {
  it('starts with bag, box, tray, jar, bottle and net', async () => {
    const res = await request(app).get('/api/packaging-types');
    expect(res.status).toBe(200);
    expect(res.body.map((t: { id: string }) => t.id).sort()).toEqual(['BAG', 'BOTTLE', 'BOX', 'JAR', 'NET', 'TRAY']);
  });

  it('a new packaging type is created (201) and can be used in an offer', async () => {
    const res = await post('/api/packaging-types', { name: 'Cesto de vime' });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/packaging-types/${res.body.id}`);
    expect(res.body.name).toBe('Cesto de vime');
    const offer = await post(`/api/producers/${producerId}/simple-offers`, {
      productId: await newProduct(producerId),
      packaging: { amount: 2, unit: 'KG' },
      packagingType: res.body.id,
      referencePrice: { cents: 600 },
    });
    expect(offer.status).toBe(201);
    expect(offer.body.packagingType).toBe(res.body.id);
    expect((await request(app).get('/api/packaging-types')).body).toHaveLength(7);
  });

  it('refuses a name already used, in any case (409), and a blank name (422)', async () => {
    const same = await post('/api/packaging-types', { name: 'SACO' });
    expect(same.status).toBe(409);
    expect(same.body.error.code).toBe('PACKAGING_TYPE_EXISTS');
    expect((await post('/api/packaging-types', { name: '  ' })).status).toBe(422);
  });
});

// The smallest valid PNG (1 x 1 pixel).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const upload = (body: Buffer, type: string) => request(app).post('/api/photos').set('Content-Type', type).send(body);

describe('AC11 photo upload: the producer sends a photo and uses it in a product or basket', () => {
  it('stores a photo, gives it back, and a product can use it', async () => {
    const res = await upload(PNG, 'image/png');
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/api\/photos\/[0-9a-f-]{36}$/);
    expect(res.headers.location).toBe(res.body.url);
    const image = await request(app).get(res.body.url);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(Buffer.from(image.body).equals(PNG)).toBe(true);
    const product = await post(`/api/producers/${producerId}/products`, {
      name: 'Eggs',
      description: 'Free-range',
      photoUrl: res.body.url,
      typeId,
      unit: 'DOZEN',
    });
    expect(product.status).toBe(201);
  });

  it('refuses what is not a JPEG, PNG or WebP image, an empty body, and photos over 2 MB', async () => {
    expect((await upload(Buffer.from('<svg/>'), 'image/svg+xml')).body.error.code).toBe('INVALID_PHOTO');
    expect((await upload(Buffer.from('<html>'), 'image/png')).body.error.code).toBe('INVALID_PHOTO');
    expect((await upload(Buffer.alloc(0), 'image/png')).status).toBe(422);
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    const res = await upload(big, 'image/png');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PHOTO_TOO_LARGE');
  });

  it('refuses a photo address that is neither an uploaded photo nor http(s), and an unknown photo is 404', async () => {
    const res = await post(`/api/producers/${producerId}/products`, {
      name: 'Eggs',
      description: 'Free-range',
      photoUrl: '/api/photos/../../etc/passwd',
      typeId,
      unit: 'DOZEN',
    });
    expect(res.status).toBe(422);
    expect((await request(app).get('/api/photos/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});

describe('AC12 deleting: a producer deletes its own items, but not what is still in use', () => {
  it('deletes a simple offer, a basket and then the product they used (204)', async () => {
    const productId = await newProduct(producerId);
    const offerId = await newSimpleOffer(producerId, productId);
    const basket = await post(`/api/producers/${producerId}/baskets`, {
      name: 'Farm basket',
      description: 'd',
      photoUrl: PHOTO,
      referencePrice: { cents: 1600 },
      composition: [{ productId, quantity: { amount: 2, unit: 'KG' } }],
    });
    expect((await request(app).delete(`/api/producers/${producerId}/products/${productId}`)).status).toBe(409);
    expect((await request(app).delete(`/api/producers/${producerId}/simple-offers/${offerId}`)).status).toBe(204);
    expect((await request(app).delete(`/api/producers/${producerId}/baskets/${basket.body.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/producers/${producerId}/products/${productId}`)).status).toBe(204);
    const catalogue = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(catalogue.body).toEqual({ products: [], simple: [], composite: [] });
  });

  it('gives 409 PRODUCT_IN_USE for a product still sold, and 404 for another producer\'s item', async () => {
    const productId = await newProduct(producerId);
    await newSimpleOffer(producerId, productId);
    const res = await request(app).delete(`/api/producers/${producerId}/products/${productId}`);
    expect(res.body.error.code).toBe('PRODUCT_IN_USE');
    const other = await newProducer('Quinta da Serrinha');
    expect((await request(app).delete(`/api/producers/${other}/products/${productId}`)).status).toBe(404);
  });

  it('refuses to delete an offer that is part of a period offer (US3): 409 OFFER_IN_USE', async () => {
    const repo = new InMemoryCatalogueRepository();
    let used = '';
    const service = new CatalogueService(repo, {
      list: async () => [{ lines: [{ offerKind: 'simple', offerId: used }] }],
    });
    const producer = await service.createProducer({ name: 'BioGoods' });
    const family = await service.createFamily({ name: 'Vegetables' });
    const type = await service.createType({ name: 'Tubers', familyId: family.id });
    const product = await service.createProduct(producer.id, {
      name: 'Potato', description: 'd', photoUrl: PHOTO, typeId: type.id, unit: 'KG',
    });
    const offer = await service.createSimpleOffer(producer.id, {
      productId: product.id, packaging: { amount: 1, unit: 'KG' }, referencePrice: { cents: 180 },
    });
    used = offer.id;
    await expect(service.deleteSimpleOffer(producer.id, offer.id)).rejects.toMatchObject({ status: 409, code: 'OFFER_IN_USE' });
    expect(await repo.findSimpleOffer(offer.id)).toBeDefined();
  });
});
