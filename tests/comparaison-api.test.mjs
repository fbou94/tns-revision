import test from 'node:test';
import assert from 'node:assert/strict';
import { simulerViaApi } from '../js/api-officielle.js';

const RUN = process.env.RUN_API_TESTS === '1';

const SCENARIOS = [
  { nom: 'Commerçant IR CA 50 000 €', inputs: { chiffreAffaires: 50000, activite: 'commerciale', imposition: 'IR', acre: false } },
  { nom: 'Commerçant IR CA 120 000 €', inputs: { chiffreAffaires: 120000, activite: 'commerciale', imposition: 'IR', acre: false } },
  { nom: 'Libéral IR CA 80 000 €', inputs: { chiffreAffaires: 80000, activite: 'liberale', imposition: 'IR', acre: false } },
  { nom: 'EURL IS rémunération dirigeant 60 000 €', inputs: { remuneration: 60000, activite: 'commerciale', imposition: 'IS', categorieJuridique: 'EURL', acre: false } },
  { nom: 'Commerçant IR CA 40 000 € + ACRE', inputs: { chiffreAffaires: 40000, activite: 'commerciale', imposition: 'IR', acre: true } },
  { nom: 'EI créée en 2026 (ACRE auto via date)', inputs: { chiffreAffaires: 70000, activite: 'commerciale', imposition: 'IR', acre: false, dateCreation: '01/01/2026' } },
];

test('scénarios réels contre l’API officielle URSSAF (réseau requis)', { skip: !RUN }, async () => {
  const rapport = [];
  for (const s of SCENARIOS) {
    const api = await simulerViaApi(s.inputs, { maxRetries: 2, delaiBaseMs: 800 });
    const sommeLignes = api.lignes.reduce((acc, l) => acc + l.montant, 0);
    rapport.push({ nom: s.nom, total: api.total, sommeLignes: Math.round(sommeLignes * 100) / 100, nbLignes: api.lignes.length });
    assert.ok(Number.isFinite(api.total) && api.total >= 0, `API a répondu un total valide pour ${s.nom}`);
    assert.ok(api.lignes.length >= 5, `détail par nature présent pour ${s.nom}`);
    assert.ok(Math.abs(sommeLignes - api.total) / Math.max(api.total, 1) < 0.05, `cohérence total vs détail pour ${s.nom}`);
  }
  console.table(rapport);
});
