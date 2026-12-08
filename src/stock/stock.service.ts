import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface ProductAvailability {
  productId: string;
  name: string;
  availableQuantity: number;
}

@Injectable()
export class StockService {
  constructor(private readonly database: DatabaseService) {}

  async listProducts(): Promise<ProductAvailability[]> {
    const result = await this.database.pool.query<ProductAvailability>(`
      SELECT product_id AS "productId", name, quantity AS "availableQuantity"
      FROM stock
      ORDER BY product_id
    `);

    return result.rows;
  }
}
