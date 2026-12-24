const test = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, ValidationPipe } = require('@nestjs/common');
const { ConfigService } = require('@nestjs/config');
const { JwtService } = require('@nestjs/jwt');
const { PassportModule } = require('@nestjs/passport');
const { Test } = require('@nestjs/testing');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { UsersController } = require('../dist/modules/users/users.controller');
const { UsersService } = require('../dist/modules/users/users.service');
const { User } = require('../dist/modules/users/user.entity');
const { JwtStrategy } = require('../dist/modules/auth/jwt.strategy');
const { Role } = require('../dist/common/enums/roles.enum');

const user = (id, role, condominiumId = 'condo-1') => ({
  id,
  role,
  condominium_id: condominiumId,
  is_active: true,
  username: id,
  email: `${id}@example.test`,
  full_name: id,
  password_hash: 'existing-hash',
});

function setup(target) {
  const saved = [];
  const repo = {
    findOne: async ({ where }) => where.id === target.id ? { ...target } : null,
    create: (value) => ({ ...value }),
    save: async (value) => {
      saved.push(value);
      return value;
    },
  };
  return { service: new UsersService(repo), saved };
}

test('el controlador entrega al servicio el usuario autenticado', async () => {
  const actor = user('resident', Role.RESIDENT);
  const dto = { full_name: 'Nuevo nombre' };
  let received;
  const controller = new UsersController({
    update: (...args) => { received = args; },
  });
  await controller.update(actor.id, dto, actor);
  assert.deepEqual(received, [actor.id, dto, actor]);
});

test('el residente puede actualizar sus datos personales y contrasena', async () => {
  const actor = user('resident', Role.RESIDENT);
  const { service, saved } = setup(actor);
  const result = await service.update(actor.id, {
    full_name: 'Nuevo nombre',
    password: 'new-password',
  }, actor);
  assert.equal(result.full_name, 'Nuevo nombre');
  assert.equal('password_hash' in result, false);
  assert.notEqual(saved[0].password_hash, actor.password_hash);
});

test('residentes y contadores no pueden editar otras cuentas', async () => {
  for (const role of [Role.RESIDENT, Role.ACCOUNTANT]) {
    const target = user('target', Role.RESIDENT);
    const { service, saved } = setup(target);
    await assert.rejects(service.update(target.id, { full_name: 'Otro' }, user('actor', role)), ForbiddenException);
    assert.equal(saved.length, 0);
  }
});

test('no se puede alterar el propio rol, condominio o estado', async () => {
  for (const role of [Role.RESIDENT, Role.ACCOUNTANT, Role.ADMIN]) {
    for (const dto of [
      { role: Role.SUPERADMIN },
      { condominium_id: 'condo-2' },
      { condominium_id: null },
      { is_active: false },
    ]) {
      const actor = user('actor', role);
      const { service, saved } = setup(actor);
      await assert.rejects(service.update(actor.id, dto, actor), ForbiddenException);
      assert.equal(saved.length, 0);
    }
  }
});

test('el administrador puede editar usuarios de su condominio y conservar sus propios campos administrativos', async () => {
  const actor = user('admin', Role.ADMIN);
  const target = user('resident', Role.RESIDENT);
  const other = setup(target);
  const result = await other.service.update(target.id, {
    role: Role.ACCOUNTANT,
    condominium_id: actor.condominium_id,
  }, actor);
  assert.equal(result.role, Role.ACCOUNTANT);
  const own = setup(actor);
  await own.service.update(actor.id, {
    role: actor.role,
    condominium_id: actor.condominium_id,
    full_name: 'Nombre actualizado',
  }, actor);
  assert.equal(own.saved.length, 1);
});

test('el administrador no puede editar otros condominios ni gestionar superadministradores', async () => {
  const actor = user('admin', Role.ADMIN);
  const cases = [
    [user('other-condo', Role.RESIDENT, 'condo-2'), { full_name: 'Otro' }],
    [user('root', Role.SUPERADMIN), { full_name: 'Otro' }],
    [user('resident', Role.RESIDENT), { role: Role.SUPERADMIN }],
    [user('resident', Role.RESIDENT), { condominium_id: 'condo-2' }],
    [user('resident', Role.RESIDENT), { condominium_id: null }],
  ];
  for (const [target, dto] of cases) {
    const { service, saved } = setup(target);
    await assert.rejects(service.update(target.id, dto, actor), ForbiddenException);
    assert.equal(saved.length, 0);
  }
  const noCondominium = user('admin', Role.ADMIN, null);
  const unassignedTarget = user('resident', Role.RESIDENT, null);
  const { service } = setup(unassignedTarget);
  await assert.rejects(service.update(unassignedTarget.id, {}, noCondominium), ForbiddenException);
});

test('el superadministrador puede administrar usuarios globalmente', async () => {
  const actor = user('root', Role.SUPERADMIN, null);
  const target = user('resident', Role.RESIDENT, 'condo-2');
  const { service } = setup(target);
  const result = await service.update(target.id, {
    role: Role.ADMIN,
    condominium_id: 'condo-3',
    is_active: false,
  }, actor);
  assert.equal(result.role, Role.ADMIN);
  assert.equal(result.condominium_id, 'condo-3');
  assert.equal(result.is_active, false);
});

test('el administrador solo crea usuarios no superadmin en su condominio', async () => {
  const actor = user('admin', Role.ADMIN);
  const dto = {
    username: 'new-user',
    email: 'new@example.test',
    full_name: 'Nuevo usuario',
    password: 'new-password',
    role: Role.RESIDENT,
    condominium_id: actor.condominium_id,
  };
  for (const invalid of [
    { ...dto, role: Role.SUPERADMIN },
    { ...dto, condominium_id: 'condo-2' },
    { ...dto, condominium_id: undefined },
    { ...dto, condominium_id: null },
  ]) {
    const { service, saved } = setup(user('unused', Role.RESIDENT));
    await assert.rejects(service.create(invalid, actor), ForbiddenException);
    assert.equal(saved.length, 0);
  }
  const { service, saved } = setup(user('unused', Role.RESIDENT));
  const result = await service.create(dto, actor);
  assert.equal(result.role, Role.RESIDENT);
  assert.equal(result.condominium_id, actor.condominium_id);
  assert.equal('password_hash' in result, false);
  assert.equal(saved.length, 1);
});

test('solo el superadministrador puede crear usuarios globales', async () => {
  const dto = {
    username: 'new-root',
    email: 'root@example.test',
    full_name: 'Nuevo superadmin',
    password: 'new-password',
    role: Role.SUPERADMIN,
  };
  for (const role of [Role.ACCOUNTANT, Role.RESIDENT]) {
    const { service } = setup(user('unused', Role.RESIDENT));
    await assert.rejects(service.create(dto, user('actor', role)), ForbiddenException);
  }
  const { service } = setup(user('unused', Role.RESIDENT));
  const result = await service.create(dto, user('root', Role.SUPERADMIN, null));
  assert.equal(result.role, Role.SUPERADMIN);
});

test('la desactivacion respeta condominio, rol y cuenta propia', async () => {
  const actor = user('admin', Role.ADMIN);
  for (const target of [
    actor,
    user('other', Role.RESIDENT, 'condo-2'),
    user('root', Role.SUPERADMIN),
    user('unassigned', Role.RESIDENT, null),
  ]) {
    const { service, saved } = setup(target);
    await assert.rejects(service.deactivate(target.id, actor), ForbiddenException);
    assert.equal(saved.length, 0);
  }
  const target = user('resident', Role.RESIDENT);
  const allowed = setup(target);
  await allowed.service.deactivate(target.id, actor);
  assert.equal(allowed.saved[0].is_active, false);
  const global = setup(user('other', Role.ADMIN, 'condo-2'));
  await global.service.deactivate('other', user('root', Role.SUPERADMIN, null));
  assert.equal(global.saved[0].is_active, false);
  const unprivileged = setup(target);
  await assert.rejects(unprivileged.service.deactivate(target.id, user('resident', Role.RESIDENT)), ForbiddenException);
});

test('PATCH exige JWT y aplica permisos al usuario autenticado', async () => {
  const resident = user('resident', Role.RESIDENT);
  const target = user('target', Role.RESIDENT);
  const users = [resident, target];
  const repo = {
    findOne: async ({ where }) => users.find((item) =>
      Object.entries(where).every(([key, value]) => item[key] === value),
    ) || null,
    save: async (value) => value,
  };
  const secret = 'test-secret';
  const module = await Test.createTestingModule({
    imports: [PassportModule],
    controllers: [UsersController],
    providers: [
      UsersService,
      JwtStrategy,
      { provide: getRepositoryToken(User), useValue: repo },
      { provide: ConfigService, useValue: { get: () => secret } },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  try {
    const url = `http://127.0.0.1:${app.getHttpServer().address().port}/users`;
    const token = new JwtService({ secret }).sign({ sub: resident.id, role: resident.role });
    const patch = (id, body, authenticated = true) => fetch(`${url}/${id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        ...(authenticated ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.equal((await patch(resident.id, { full_name: 'Nuevo nombre' }, false)).status, 401);
    assert.equal((await patch(target.id, { full_name: 'Otro' })).status, 403);
    assert.equal((await patch(resident.id, { role: Role.SUPERADMIN })).status, 403);
    assert.equal((await patch(resident.id, { full_name: 'Nuevo nombre' })).status, 200);
  } finally {
    await app.close();
  }
});

test('POST y DELETE aplican roles y autorizacion por condominio mediante HTTP', async () => {
  const condominiumId = 'c0a80101-0000-4000-8000-000000000001';
  const otherId = 'c0a80101-0000-4000-8000-000000000002';
  const admin = user('admin', Role.ADMIN, condominiumId);
  const resident = user('resident', Role.RESIDENT, condominiumId);
  const other = user('other', Role.RESIDENT, otherId);
  const root = user('root', Role.SUPERADMIN, null);
  const users = [admin, resident, other, root];
  const repo = {
    findOne: async ({ where }) => users.find((item) =>
      Object.entries(where).every(([key, value]) => item[key] === value),
    ) || null,
    create: (value) => ({ ...value }),
    save: async (value) => value,
  };
  const secret = 'test-secret';
  const module = await Test.createTestingModule({
    imports: [PassportModule],
    controllers: [UsersController],
    providers: [
      UsersService,
      JwtStrategy,
      { provide: getRepositoryToken(User), useValue: repo },
      { provide: ConfigService, useValue: { get: () => secret } },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  try {
    const url = `http://127.0.0.1:${app.getHttpServer().address().port}/users`;
    const jwt = new JwtService({ secret });
    const request = (method, path, actor, body) => fetch(`${url}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(actor ? { authorization: `Bearer ${jwt.sign({ sub: actor.id })}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const dto = {
      username: 'created',
      email: 'created@example.test',
      full_name: 'Nuevo usuario',
      password: 'new-password',
      role: Role.RESIDENT,
      condominium_id: condominiumId,
    };
    assert.equal((await request('POST', '', null, dto)).status, 401);
    assert.equal((await request('POST', '', resident, dto)).status, 403);
    assert.equal((await request('POST', '', admin, { ...dto, role: Role.SUPERADMIN })).status, 403);
    assert.equal((await request('POST', '', admin, { ...dto, condominium_id: otherId })).status, 403);
    assert.equal((await request('POST', '', admin, dto)).status, 201);
    assert.equal((await request('DELETE', '/other', admin)).status, 403);
    assert.equal((await request('DELETE', '/root', admin)).status, 403);
    assert.equal((await request('DELETE', '/admin', admin)).status, 403);
    assert.equal((await request('DELETE', '/resident', admin)).status, 200);
  } finally {
    await app.close();
  }
});
