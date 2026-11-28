const { app, request, sequelize, resetDb, createUserAndToken } = require('./helpers');

beforeAll(resetDb);
afterAll(() => sequelize.close());

const valid = {
  firstname: 'Ana', surname: 'Silva', email: 'ana@mail.com', password: '123@123', confirmPassword: '123@123',
};

describe('POST /v1/user', () => {
  it('cadastra usuário (201) sem expor a senha', async () => {
    const res = await request(app).post('/v1/user').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.password).toBeUndefined();
  });

  it('retorna 400 com senhas diferentes, email inválido ou duplicado', async () => {
    expect((await request(app).post('/v1/user').send({ ...valid, email: 'b@mail.com', confirmPassword: 'x' })).status).toBe(400);
    expect((await request(app).post('/v1/user').send({ ...valid, email: 'invalido' })).status).toBe(400);
    expect((await request(app).post('/v1/user').send(valid)).status).toBe(400);
  });
});

describe('token JWT', () => {
  it('gera token (200) e rejeita credenciais erradas (400)', async () => {
    const ok = await request(app).post('/v1/user/token').send({ email: 'ana@mail.com', password: '123@123' });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe('string');

    const bad = await request(app).post('/v1/user/token').send({ email: 'ana@mail.com', password: 'errada' });
    expect(bad.status).toBe(400);
  });
});

describe('GET/PUT/DELETE /v1/user/:id', () => {
  it('fluxo completo', async () => {
    const { user, auth } = await createUserAndToken('fluxo@mail.com');

    const get = await request(app).get(`/v1/user/${user.id}`);
    expect(get.status).toBe(200);
    expect(get.body).toEqual({ id: user.id, firstname: 'User', surname: 'Test', email: 'fluxo@mail.com' });
    expect((await request(app).get('/v1/user/9999')).status).toBe(404);

    const body = { firstname: 'Novo', surname: 'Nome', email: 'novo@mail.com' };
    expect((await request(app).put(`/v1/user/${user.id}`).send(body)).status).toBe(401);
    expect((await request(app).put(`/v1/user/${user.id}`).set(auth).send({ email: 'x' })).status).toBe(400);
    expect((await request(app).put('/v1/user/9999').set(auth).send(body)).status).toBe(404);
    const put = await request(app).put(`/v1/user/${user.id}`).set(auth).send(body);
    expect(put.status).toBe(204);
    expect(put.text).toBe('');

    expect((await request(app).delete(`/v1/user/${user.id}`)).status).toBe(401);
    expect((await request(app).delete(`/v1/user/${user.id}`).set(auth)).status).toBe(204);
    expect((await request(app).delete(`/v1/user/${user.id}`).set(auth)).status).toBe(404);
  });

  it('rejeita token inválido com 401', async () => {
    const res = await request(app).delete('/v1/user/1').set({ Authorization: 'Bearer abc' });
    expect(res.status).toBe(401);
  });
});
