import test from 'node:test';
import assert from 'node:assert/strict';
import { simulerViaApi } from '../js/api-officielle.js';
import { calculerCotisations } from '../js/moteur.js';

const RUN = process.env.RUN_API_TESTS === '1';

const SCENARIOS = [
  { nom: 'Commerçant IR CA 50 000 €', inputs: { chiffreAffaires: 50000, activite: 'commerciale', imposition: 'IR', acre: false } },
  { nom: 'Commerçant IR CA 120 000 €', inputs: { chiffreAffaires: 120000, activite: 'commerciale', imposition: 'IR', acre: false } },
  { nom: 'Libéral IR CA 80 000 €', inputs: { chiffreAffaires: 80000, activite: 'liberale', imposition: 'IR', acre: false } },
  { nom: 'Commerçant IS CA 60 000 € + charges 20 000 €', inputs: { chiffreAffaires: 60000, charges: 20000, activite: 'commerciale', imposition: 'IS', acre: false } },
  { nom: 'Commerçant IR CA 40 000 € + ACRE', inputs: { chiffreAffaires: 40000, activite: 'commerciale', imposition: 'IR', acre: true } },
  { nom: 'EI créée en 2026 (ACRE auto via date)', inputs: { chiffreAffaires: 70000, activite: 'commerciale', imposition: 'IR', acre: false, dateCreation: '01/01/2026' } },
];

test('comparaison API officielle vs moteur local (réseau requis)', { skip: !RUN }, async () => {
  const rapport = [];
  for (const s of SCENARIOS) {
    const api = await simulerViaApi(s.inputs, { maxRetries: 2, delaiBaseMs: 800 });
    const local = calculerCotisations({
      revenu: s.inputs.chiffreAffaires,
      regime: s.inputs.activite === 'liberale' ? 'liberal' : 'commercant',
      annee: 2025,
      acre: s.inputs.acre,
    });
    const ecart = api.total - local.total;
    const ecartPct = local.total > 0 ? (ecart / local.total) * 100 : 0;
    rapport.push({ nom: s.nom, api: api.total, local: local.total, ecart: Math.round(ecart * 100) / 100, ecartPct: Math.round(ecartPct * 10) / 10 });
  }
  console.table(rapport);
  for (const r of rapport) {
    assert.ok(Number.isFinite(r.api) && r.api >= 0, `API a répondu un total valide pour ${r.nom}`);
  }
});
