const { app, request, sequelize, resetDb, createUserAndToken } = require('./helpers');

let auth;
beforeAll(async () => {
  await resetDb();
  ({ auth } = await createUserAndToken());
});
afterAll(() => sequelize.close());

describe('CRUD de categorias', () => {
  it('exige token no POST (401) e valida o payload (400)', async () => {
    expect((await request(app).post('/v1/category').send({ name: 'A', slug: 'a' })).status).toBe(401);
    expect((await request(app).post('/v1/category').set(auth).send({ name: 'A' })).status).toBe(400);
  });

  it('cria, busca, atualiza e remove', async () => {
    const created = await request(app).post('/v1/category').set(auth).send({ name: 'Shoes', slug: 'shoes', use_in_menu: true });
    expect(created.status).toBe(201);
    const { id } = created.body;

    const get = await request(app).get(`/v1/category/${id}`);
    expect(get.body).toEqual({ id, name: 'Shoes', slug: 'shoes', use_in_menu: true });

    expect((await request(app).put(`/v1/category/${id}`).set(auth).send({ name: 'Tênis' })).status).toBe(204);
    expect((await request(app).get(`/v1/category/${id}`)).body.name).toBe('Tênis');
    expect((await request(app).put('/v1/category/999').set(auth).send({ name: 'x' })).status).toBe(404);

    expect((await request(app).delete(`/v1/category/${id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/v1/category/${id}`)).status).toBe(404);
  });
});

describe('GET /v1/category/search', () => {
  beforeAll(async () => {
    for (let i = 1; i <= 15; i += 1) {
      await request(app).post('/v1/category').set(auth).send({ name: `Cat ${i}`, slug: `cat-${i}`, use_in_menu: i % 2 === 0 });
    }
  });

  it('pagina com padrão 12 e aceita limit=-1', async () => {
    const def = await request(app).get('/v1/category/search');
    expect(def.body.data).toHaveLength(12);
    expect(def.body).toMatchObject({ total: 15, limit: 12, page: 1 });

    const p2 = await request(app).get('/v1/category/search?limit=10&page=2');
    expect(p2.body.data).toHaveLength(5);

    const all = await request(app).get('/v1/category/search?limit=-1');
    expect(all.body.data).toHaveLength(15);
    expect(all.body).toMatchObject({ limit: -1, page: 1 });
  });

  it('filtra por use_in_menu e limita campos', async () => {
    const res = await request(app).get('/v1/category/search?limit=-1&use_in_menu=true&fields=name,slug');
    expect(res.body.total).toBe(7);
    expect(Object.keys(res.body.data[0])).toEqual(['name', 'slug']);
  });

  it('retorna 400 para parâmetros inválidos', async () => {
    expect((await request(app).get('/v1/category/search?limit=abc')).status).toBe(400);
    expect((await request(app).get('/v1/category/search?page=0')).status).toBe(400);
    expect((await request(app).get('/v1/category/search?fields=senha')).status).toBe(400);
  });
});
