import { Router } from 'express';
import type { PeopleService } from '../domain/people.js';

// Task T7 (FR-06, domain model D6): the managers of an AMAP and the people and roles of a farm, as resources under
// the AMAP and the farm. The access rules (src/access/policy.ts) say who may call each route.
export function peopleRouter(people: PeopleService): Router {
  const router = Router();

  // AC10, AC12: the AMAP's managers; naming one by email (201; `invited` when an account was created for them).
  router.get('/amaps/:amapId/managers', async (req, res) => res.json(await people.managersOf(req.params.amapId, req.actor?.personId)));
  router.delete('/amaps/:amapId/managers/:personId', async (req, res) => {
    await people.removeManager(req.params.amapId, req.params.personId, req.actor!.personId);
    res.status(204).end();
  });
  router.post('/amaps/:amapId/managers', async (req, res) => {
    const named = await people.addManager(req.params.amapId, req.body ?? {}, req.actor!);
    res.status(201).location(`/api/amaps/${req.params.amapId}/managers`).json(named);
  });

  // AC11, AC12, AC15, AC17: the farm's people (FarmMembers) and their roles.
  router.get('/producers/:producerId/members', async (req, res) => res.json(await people.peopleOf(req.params.producerId)));
  router.post('/producers/:producerId/members', async (req, res) => {
    const added = await people.addPerson(req.params.producerId, req.body ?? {});
    res.status(201).location(`/api/producers/${req.params.producerId}/members/${added.id}`).json(added);
  });
  router.put('/producers/:producerId/members/:memberId', async (req, res) =>
    res.json(await people.changePerson(req.params.producerId, req.params.memberId, req.body ?? {})),
  );
  router.delete('/producers/:producerId/members/:memberId', async (req, res) => {
    await people.removePerson(req.params.producerId, req.params.memberId);
    res.status(204).end();
  });

  // AC15, AC16: the farm's roles (FarmRoles), with how many people have each.
  router.get('/producers/:producerId/farm-roles', async (req, res) => res.json(await people.rolesOf(req.params.producerId)));
  router.post('/producers/:producerId/farm-roles', async (req, res) => {
    const role = await people.createRole(req.params.producerId, req.body ?? {});
    res.status(201).location(`/api/producers/${req.params.producerId}/farm-roles/${role.id}`).json(role);
  });
  router.put('/producers/:producerId/farm-roles/:roleId', async (req, res) =>
    res.json(await people.changeRole(req.params.producerId, req.params.roleId, req.body ?? {})),
  );
  router.delete('/producers/:producerId/farm-roles/:roleId', async (req, res) => {
    await people.deleteRole(req.params.producerId, req.params.roleId);
    res.status(204).end();
  });

  return router;
}
