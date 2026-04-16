import { AppDataSource } from '../src/database/data-source';

async function main(): Promise<void> {
  await AppDataSource.initialize();
  try {
    const migrations = await AppDataSource.runMigrations({
      transaction: 'all',
    });
    // eslint-disable-next-line no-console
    console.log('Migrations applied:', migrations.map((m) => m.name));
  } finally {
    await AppDataSource.destroy();
  }
}

void main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

