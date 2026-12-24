import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { validateProductionConfig } from '../production-config';
import { seedDemoData } from './seed-demo';

async function prepare() {
  if (process.env.DB_INITIALIZE !== 'true') {
    if (process.env.SEED_DEMO_DATA === 'true') {
      throw new Error('SEED_DEMO_DATA requiere DB_INITIALIZE=true');
    }
    console.log('Inicializacion de base de datos desactivada');
    return;
  }
  if (process.env.NODE_ENV !== 'production') {
    throw new Error('La inicializacion protegida requiere NODE_ENV=production');
  }
  validateProductionConfig(process.env);

  const app = await NestFactory.createApplicationContext(AppModule);
  const db = app.get(DataSource);
  const runner = db.createQueryRunner();
  await runner.connect();
  try {
    await runner.query('SELECT pg_advisory_lock($1)', [93712451]);
    const tables: { tablename: string }[] = await runner.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = current_schema()",
    );
    const hasMarker = tables.some((table) => table.tablename === 'app_initialization');
    if (!hasMarker) {
      if (tables.length > 0) {
        throw new Error('La base no esta vacia; se cancela la inicializacion para proteger los datos');
      }
      await runner.query(
        'CREATE TABLE app_initialization (id integer PRIMARY KEY, schema_ready boolean NOT NULL, demo_seeded boolean NOT NULL)',
      );
      await runner.query('INSERT INTO app_initialization VALUES (1, false, false)');
      await db.synchronize();
      await runner.query('UPDATE app_initialization SET schema_ready = true WHERE id = 1');
      console.log('Esquema inicial creado');
    }

    const rows: { schema_ready: boolean; demo_seeded: boolean }[] = await runner.query(
      'SELECT schema_ready, demo_seeded FROM app_initialization WHERE id = 1',
    );
    if (rows.length !== 1 || !rows[0].schema_ready) {
      throw new Error('Inicializacion incompleta: revisar la base antes de continuar');
    }
    if (process.env.SEED_DEMO_DATA === 'true' && !rows[0].demo_seeded) {
      const password = process.env.DEMO_USER_PASSWORD;
      if (!password || password.length < 12) {
        throw new Error('DEMO_USER_PASSWORD debe tener al menos 12 caracteres');
      }
      await db.transaction(async (manager) => {
        await seedDemoData(manager, password);
        await manager.query('UPDATE app_initialization SET demo_seeded = true WHERE id = 1');
      });
      console.log('Datos ficticios de demostracion creados');
    }
  } finally {
    await runner.query('SELECT pg_advisory_unlock($1)', [93712451]);
    await runner.release();
    await app.close();
  }
}

prepare().catch((error: unknown) => {
  console.error('Error preparando la base de datos:', error);
  process.exitCode = 1;
});
