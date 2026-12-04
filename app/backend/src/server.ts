import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { CatalogueService } from './domain/catalogue.js';
import { PrismaCatalogueRepository } from './repositories/prismaCatalogueRepository.js';

// Production wiring: the catalogue is stored in PostgreSQL (DATABASE_URL in .env).
const catalogue = new CatalogueService(new PrismaCatalogueRepository(new PrismaClient()));

const port = Number(process.env.PORT ?? 3000);
createApp({ catalogue }).listen(port, () => {
  console.log(`FAIR-AMAP API on http://localhost:${port}`);
});
