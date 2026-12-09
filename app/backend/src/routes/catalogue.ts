import { Router } from 'express';
import type { CatalogueService } from '../domain/catalogue.js';

// REST resources of the product catalogue (US1). Producers are created here only to own a catalogue:
// authentication and roles are task T6 (João).
export function catalogueRouter(service: CatalogueService): Router {
  const router = Router();

  const created = (res: import('express').Response, path: string, body: { id: string }) =>
    res.status(201).location(`${path}/${body.id}`).json(body);

  router.post('/producers', async (req, res) => created(res, '/api/producers', await service.createProducer(req.body ?? {})));
  router.get('/producers', async (_req, res) => res.json(await service.listProducers()));
  router.get('/producers/:producerId', async (req, res) => res.json(await service.getProducer(req.params.producerId)));
  // Name or contact email of the farm (proposal P6).
  router.patch('/producers/:producerId', async (req, res) =>
    res.json(await service.updateProducer(req.params.producerId, req.body ?? {})),
  );

  router.post('/product-families', async (req, res) =>
    created(res, '/api/product-families', await service.createFamily(req.body ?? {})),
  );
  router.get('/product-families', async (_req, res) => res.json(await service.listFamilies()));
  router.get('/product-families/:id', async (req, res) => res.json(await service.getFamily(req.params.id)));

  router.post('/product-types', async (req, res) =>
    created(res, '/api/product-types', await service.createType(req.body ?? {})),
  );
  router.get('/product-types', async (_req, res) => res.json(await service.listTypes()));
  router.post('/packaging-types', async (req, res) =>
    created(res, '/api/packaging-types', await service.createPackagingType(req.body ?? {})),
  );
  router.get('/packaging-types', async (_req, res) => res.json(await service.listPackagingTypes()));
  router.get('/product-types/:id', async (req, res) => res.json(await service.getType(req.params.id)));

  router.post('/producers/:producerId/products', async (req, res) => {
    const { producerId } = req.params;
    created(res, `/api/producers/${producerId}/products`, await service.createProduct(producerId, req.body ?? {}));
  });
  router.get('/producers/:producerId/products', async (req, res) =>
    res.json(await service.listProducts(req.params.producerId)),
  );
  router.get('/producers/:producerId/products/:id', async (req, res) =>
    res.json(await service.getProduct(req.params.producerId, req.params.id)),
  );
  router.put('/producers/:producerId/products/:id', async (req, res) =>
    res.json(await service.updateProduct(req.params.producerId, req.params.id, req.body ?? {})),
  );
  router.delete('/producers/:producerId/products/:id', async (req, res) => {
    await service.deleteProduct(req.params.producerId, req.params.id);
    res.status(204).end();
  });

  router.post('/producers/:producerId/simple-offers', async (req, res) => {
    const { producerId } = req.params;
    created(res, `/api/producers/${producerId}/simple-offers`, await service.createSimpleOffer(producerId, req.body ?? {}));
  });
  router.get('/producers/:producerId/simple-offers', async (req, res) =>
    res.json(await service.listSimpleOffers(req.params.producerId)),
  );
  router.get('/producers/:producerId/simple-offers/:id', async (req, res) =>
    res.json(await service.getSimpleOffer(req.params.producerId, req.params.id)),
  );
  router.put('/producers/:producerId/simple-offers/:id', async (req, res) =>
    res.json(await service.updateSimpleOffer(req.params.producerId, req.params.id, req.body ?? {})),
  );
  router.delete('/producers/:producerId/simple-offers/:id', async (req, res) => {
    await service.deleteSimpleOffer(req.params.producerId, req.params.id);
    res.status(204).end();
  });

  router.post('/producers/:producerId/baskets', async (req, res) => {
    const { producerId } = req.params;
    created(res, `/api/producers/${producerId}/baskets`, await service.createBasket(producerId, req.body ?? {}));
  });
  router.get('/producers/:producerId/baskets', async (req, res) =>
    res.json(await service.listBaskets(req.params.producerId)),
  );
  router.get('/producers/:producerId/baskets/:id', async (req, res) =>
    res.json(await service.getBasket(req.params.producerId, req.params.id)),
  );
  router.put('/producers/:producerId/baskets/:id', async (req, res) =>
    res.json(await service.updateBasket(req.params.producerId, req.params.id, req.body ?? {})),
  );
  router.delete('/producers/:producerId/baskets/:id', async (req, res) => {
    await service.deleteBasket(req.params.producerId, req.params.id);
    res.status(204).end();
  });

  // Products, simple offers and baskets of one producer, together.
  router.get('/producers/:producerId/catalogue', async (req, res) =>
    res.json(await service.catalogue(req.params.producerId)),
  );

  return router;
}
