import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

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

async function newProduct(pid: string, name = 'Potato') {
  const res = await post(`/api/producers/${pid}/products`, { name, description: 'Waxy potato', photoUrl: PHOTO, typeId });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function newSimpleOffer(pid: string, productId: string, packaging = { amount: 1, unit: 'KG' }, cents = 180) {
  const res = await post(`/api/producers/${pid}/simple-offers`, { productId, packaging, referencePrice: { cents } });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

beforeEach(async () => {
  app = createApp();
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
  });
});

describe('AC2 composite offer: a producer defines a basket made of products with quantities', () => {
  it('creates a basket with name, description, photo, price and composition', async () => {
    const potato = await newProduct(producerId, 'Potato');
    const onion = await newProduct(producerId, 'Onion');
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
    const res = await post(`/api/producers/${producerId}/products`, { ...body, typeId });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_FIELD');
  });

  it('rejects a blank name and a photo that is not an http(s) URL', async () => {
    const blank = await post(`/api/producers/${producerId}/products`, { name: '   ', description: 'd', photoUrl: PHOTO, typeId });
    expect(blank.status).toBe(422);
    const bad = await post(`/api/producers/${producerId}/products`, { name: 'n', description: 'd', photoUrl: 'ftp://x/y.jpg', typeId });
    expect(bad.status).toBe(422);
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
    const otherProduct = await newProduct(other, 'Olive oil');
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

  it('lists only the producer\'s own offers', async () => {
    const other = await newProducer('Quinta da Serrinha');
    await newSimpleOffer(other, await newProduct(other, 'Olive oil'), { amount: 1, unit: 'L' }, 900);
    await newSimpleOffer(producerId, await newProduct(producerId));
    const mine = await request(app).get(`/api/producers/${producerId}/catalogue`);
    expect(mine.body.simple).toHaveLength(1);
    expect(mine.body.simple[0].producerId).toBe(producerId);
  });
});

describe('AC7 classification: a product has a type, a type belongs to a family', () => {
  it('rejects an unknown product type and an unknown family', async () => {
    const product = await post(`/api/producers/${producerId}/products`, {
      name: 'Potato',
      description: 'd',
      photoUrl: PHOTO,
      typeId: 'nope',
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
    }
    expect((await post('/api/producers/unknown/products', { name: 'n' })).status).toBe(404);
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
      .send({ name: 'Red potato', description: 'Red-skinned potato', photoUrl: PHOTO, typeId });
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
    const onion = await newProduct(producerId, 'Onion');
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
      .send({ name: '', description: 'd', photoUrl: PHOTO, typeId });
    expect(res.status).toBe(422);
  });

  it('does not let a producer edit another producer\'s item', async () => {
    const other = await newProducer('Quinta da Serrinha');
    const otherProduct = await newProduct(other, 'Olive oil');
    const res = await request(app)
      .put(`/api/producers/${producerId}/products/${otherProduct}`)
      .send({ name: 'Mine now', description: 'd', photoUrl: PHOTO, typeId });
    expect(res.status).toBe(404);
  });
});
