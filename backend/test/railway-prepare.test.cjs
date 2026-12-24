const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { rootCertificates } = require('node:tls');
const { Client } = require('pg');
const { validateProductionConfig } = require('../dist/production-config');
const { databaseSslOptions } = require('../dist/database/connection-config');

test('TLS exige certificado valido y verificacion para conexiones a Supabase', () => {
  const host = 'aws-0-us-east-1.pooler.supabase.com';
  const ca = rootCertificates[0];
  assert.equal(databaseSslOptions('localhost'), undefined);
  assert.equal(databaseSslOptions('localhost', 'false'), undefined);
  assert.throws(() => databaseSslOptions(host), /DB_SSL=true/);
  assert.throws(() => databaseSslOptions(host, 'false'), /DB_SSL=true/);
  assert.throws(() => databaseSslOptions(host, 'true'), /DB_SSL_CA/);
  assert.throws(() => databaseSslOptions(host, 'true', 'invalid'), /certificado PEM valido/);
  assert.throws(() => databaseSslOptions(host, 'invalid', ca), /DB_SSL debe ser/);
  assert.throws(() => databaseSslOptions('localhost', 'false', ca), /DB_SSL_CA/);
  const ssl = databaseSslOptions(host, 'true', ca);
  assert.equal(ssl.ca, ca);
  assert.equal(ssl.rejectUnauthorized, true);
  const ipSsl = databaseSslOptions('127.0.0.1', 'true', ca);
  const peer = { subject: { CN: 'localhost' }, subjectaltname: 'DNS:localhost' };
  assert.equal(ipSsl.checkServerIdentity('localhost', peer).code, 'ERR_TLS_CERT_ALTNAME_INVALID');
});

test('configuracion de produccion exige secreto y origen HTTPS', () => {
  const valid = {
    NODE_ENV: 'production',
    JWT_SECRET: 'test-secret-with-more-than-32-characters',
    FRONTEND_URL: 'https://frontend.example.test',
  };
  assert.doesNotThrow(() => validateProductionConfig(valid));
  assert.throws(() => validateProductionConfig({ ...valid, JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => validateProductionConfig({ ...valid, FRONTEND_URL: 'http://frontend.example.test' }), /FRONTEND_URL/);
  assert.throws(() => validateProductionConfig({ ...valid, FRONTEND_URL: 'https://frontend.example.test/path' }), /FRONTEND_URL/);
  assert.doesNotThrow(() => validateProductionConfig({ NODE_ENV: 'development' }));
});

test('inicializacion real es repetible y rechaza bases no vacias', {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  const admin = new Client({ connectionString: url.toString() });
  await admin.connect();
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const emptyName = `demo_test_${suffix}`;
  const occupiedName = `occupied_test_${suffix}`;
  try {
    await admin.query(`CREATE DATABASE "${emptyName}"`);
    await admin.query(`CREATE DATABASE "${occupiedName}"`);
    const config = {
      ...process.env,
      NODE_ENV: 'production',
      DB_HOST: url.hostname,
      DB_PORT: url.port || '5432',
      DB_USERNAME: decodeURIComponent(url.username),
      DB_PASSWORD: decodeURIComponent(url.password),
      DB_INITIALIZE: 'true',
      SEED_DEMO_DATA: 'true',
      DEMO_USER_PASSWORD: 'temporary-demo-password',
      JWT_SECRET: 'temporary-jwt-secret-for-validation-only-123',
      FRONTEND_URL: 'https://demo.example.test',
    };
    const run = (database) => spawnSync(process.execPath, ['dist/database/prepare.js'], {
      cwd: process.cwd(), env: { ...config, DB_DATABASE: database }, encoding: 'utf8',
    });
    const first = run(emptyName);
    assert.equal(first.status, 0, first.stderr);
    const second = run(emptyName);
    assert.equal(second.status, 0, second.stderr);
    const demo = new Client({ ...configToClient(config), database: emptyName });
    await demo.connect();
    try {
      assert.equal(Number((await demo.query('SELECT count(*) FROM users')).rows[0].count), 3);
      assert.equal(Number((await demo.query('SELECT count(*) FROM condominiums')).rows[0].count), 1);
      assert.equal(Number((await demo.query('SELECT count(*) FROM debts')).rows[0].count), 1);
      assert.equal((await demo.query('SELECT demo_seeded FROM app_initialization')).rows[0].demo_seeded, true);
    } finally {
      await demo.end();
    }
    const occupied = new Client({ ...configToClient(config), database: occupiedName });
    await occupied.connect();
    try {
      await occupied.query('CREATE TABLE existing_data (value text)');
      await occupied.query("INSERT INTO existing_data VALUES ('preservado')");
      const blocked = run(occupiedName);
      assert.notEqual(blocked.status, 0);
      assert.match(blocked.stderr, /base no esta vacia/);
      assert.equal((await occupied.query('SELECT value FROM existing_data')).rows[0].value, 'preservado');
    } finally {
      await occupied.end();
    }
  } finally {
    await admin.end();
  }
});

function configToClient(config) {
  return {
    host: config.DB_HOST,
    port: Number(config.DB_PORT),
    user: config.DB_USERNAME,
    password: config.DB_PASSWORD,
  };
}
