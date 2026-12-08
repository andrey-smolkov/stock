import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString?.trim()) {
      throw new Error('DATABASE_URL must be set to a PostgreSQL connection string');
    }

    this.pool = new Pool({ connectionString });
    this.pool.on('error', (error) => console.error('Idle PostgreSQL connection failed', error));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
