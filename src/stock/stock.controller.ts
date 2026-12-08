import { Controller, Get } from '@nestjs/common';
import { StockService, type ProductAvailability } from './stock.service';

@Controller('products')
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Get()
  listProducts(): Promise<ProductAvailability[]> {
    return this.stockService.listProducts();
  }
}
