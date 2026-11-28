const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const { app, request, sequelize, resetDb, createUserAndToken, PNG } = require('./helpers');

let auth;
let catA;
let catB;

const base = (extra = {}) => ({
  enabled: true,
  name: 'Produto 01',
  slug: 'produto-01',
  stock: 10,
  description: 'Descrição do produto 01',
  price: 119.9,
  price_with_discount: 99.9,
  category_ids: [catA, catB],
  images: [{ type: 'image/png', content: PNG }],
  options: [
    { title: 'Tamanho', shape: 'square', radius: '4px', type: 'text', value: ['PP', 'GG', 'M'] },
    { title: 'Cor', shape: 'circle', type: 'color', values: ['#000', '#333'] },
  ],
  ...extra,
});

beforeAll(async () => {
  await resetDb();
  ({ auth } = await createUserAndToken());
  catA = (await request(app).post('/v1/category').set(auth).send({ name: 'A', slug: 'a' })).body.id;
  catB = (await request(app).post('/v1/category').set(auth).send({ name: 'B', slug: 'b' })).body.id;
});
afterAll(() => sequelize.close());

describe('POST /v1/product', () => {
  it('exige token (401) e valida payload (400)', async () => {
    expect((await request(app).post('/v1/product').send(base())).status).toBe(401);
    expect((await request(app).post('/v1/product').set(auth).send(base({ price: 'x' }))).status).toBe(400);
    expect((await request(app).post('/v1/product').set(auth).send(base({ category_ids: [999] }))).status).toBe(400);
    expect((await request(app).post('/v1/product').set(auth).send(base({ images: [{ type: 'text/plain', content: PNG }] }))).status).toBe(400);
    expect((await request(app).post('/v1/product').set(auth).send(base({ options: [{ title: 'x', shape: 'triangle', values: ['a'] }] }))).status).toBe(400);
  });

  it('cria produto com categorias, imagens e opções', async () => {
    const res = await request(app).post('/v1/product').set(auth).send(base());
    expect(res.status).toBe(201);

    const { body } = await request(app).get(`/v1/product/${res.body.id}`);
    expect(body).toMatchObject({ name: 'Produto 01', price: 119.9, stock: 10, category_ids: [catA, catB] });
    expect(body.images).toHaveLength(1);
    expect(body.options.map((o) => o.values)).toEqual([['PP', 'GG', 'M'], ['#000', '#333']]);
    expect(body.options[0]).toMatchObject({ shape: 'square', radius: 4, type: 'text' });

    const file = path.join(config.uploadDir, body.images[0].content.split('/media/')[1]);
    expect(fs.existsSync(file)).toBe(true);
  });
});

describe('PUT /v1/product/:id', () => {
  it('atualiza dados, categorias, imagens e opções', async () => {
    const created = (await request(app).post('/v1/product').set(auth).send(base({ slug: 'upd' }))).body;
    const [img] = created.images;
    const [opt1, opt2] = created.options;
    const file = path.join(config.uploadDir, img.content.split('/media/')[1]);

    const body = {
      name: 'Atualizado',
      price: 49.9,
      price_with_discount: 0,
      category_ids: [catB],
      images: [{ id: img.id, deleted: true }, { type: 'image/png', content: PNG }],
      options: [{ id: opt1.id, deleted: true }, { id: opt2.id, radius: '10px' }, { title: 'Tipo', values: ['algodão'] }],
    };
    expect((await request(app).put(`/v1/product/${created.id}`).send(body)).status).toBe(401);
    expect((await request(app).put(`/v1/product/${created.id}`).set(auth).send({ ...body, stock: -1 })).status).toBe(400);
    expect((await request(app).put('/v1/product/9999').set(auth).send(body)).status).toBe(404);
    expect((await request(app).put(`/v1/product/${created.id}`).set(auth).send(body)).status).toBe(204);

    const after = (await request(app).get(`/v1/product/${created.id}`)).body;
    expect(after).toMatchObject({ name: 'Atualizado', price: 49.9, category_ids: [catB] });
    expect(after.images).toHaveLength(1);
    expect(after.images[0].id).not.toBe(img.id);
    expect(after.options.map((o) => o.title)).toEqual(['Cor', 'Tipo']);
    expect(after.options[0].radius).toBe(10);
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe('DELETE /v1/product/:id', () => {
  it('remove produto e arquivos', async () => {
    const created = (await request(app).post('/v1/product').set(auth).send(base({ slug: 'del' }))).body;
    expect((await request(app).delete(`/v1/product/${created.id}`)).status).toBe(401);
    expect((await request(app).delete(`/v1/product/${created.id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/v1/product/${created.id}`)).status).toBe(404);
    expect((await request(app).delete(`/v1/product/${created.id}`).set(auth)).status).toBe(404);
    expect(fs.existsSync(path.join(config.uploadDir, `product-${created.id}`))).toBe(false);
  });
});

describe('GET /v1/product/search', () => {
  let optionId;
  beforeAll(async () => {
    await sequelize.sync({ force: true });
    ({ auth } = await createUserAndToken());
    catA = (await request(app).post('/v1/category').set(auth).send({ name: 'A', slug: 'a' })).body.id;
    catB = (await request(app).post('/v1/category').set(auth).send({ name: 'B', slug: 'b' })).body.id;

    const tenis = await request(app).post('/v1/product').set(auth).send(base({
      name: 'Tênis Runner', slug: 'tenis', price: 150, category_ids: [catA],
      options: [{ title: 'Tamanho', values: ['40', '41'] }],
    }));
    optionId = tenis.body.options[0].id;
    await request(app).post('/v1/product').set(auth).send(base({
      name: 'Camiseta', slug: 'camiseta', description: 'Algodão', price: 50, category_ids: [catB], images: [], options: [],
    }));
    await request(app).post('/v1/product').set(auth).send(base({
      name: 'Bolsa', slug: 'bolsa', price: 300, category_ids: [catA, catB], images: [], options: [],
    }));
  });

  const names = (res) => res.body.data.map((p) => p.name);

  it('lista com paginação padrão', async () => {
    const res = await request(app).get('/v1/product/search');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 3, limit: 12, page: 1 });
    expect((await request(app).get('/v1/product/search?limit=2&page=2')).body.data).toHaveLength(1);
    expect((await request(app).get('/v1/product/search?limit=-1')).body.limit).toBe(-1);
  });

  it('filtra por match, categorias, preço e opções', async () => {
    expect(names(await request(app).get('/v1/product/search?match=Tênis'))).toEqual(['Tênis Runner']);
    expect(names(await request(app).get('/v1/product/search?match=algod'))).toEqual(['Camiseta']);
    expect(names(await request(app).get(`/v1/product/search?category_ids=${catA}`))).toEqual(['Tênis Runner', 'Bolsa']);
    expect(names(await request(app).get('/v1/product/search?price-range=100-200'))).toEqual(['Tênis Runner']);
    expect(names(await request(app).get(`/v1/product/search?option[${optionId}]=41,99`))).toEqual(['Tênis Runner']);
    expect((await request(app).get(`/v1/product/search?option[${optionId}]=45`)).body.total).toBe(0);
  });

  it('limita campos e valida parâmetros', async () => {
    const res = await request(app).get('/v1/product/search?fields=name,images,price&match=Tênis');
    expect(Object.keys(res.body.data[0])).toEqual(['name', 'images', 'price']);
    expect((await request(app).get('/v1/product/search?price-range=abc')).status).toBe(400);
    expect((await request(app).get('/v1/product/search?category_ids=a')).status).toBe(400);
    expect((await request(app).get('/v1/product/search?limit=0')).status).toBe(400);
  });
});
