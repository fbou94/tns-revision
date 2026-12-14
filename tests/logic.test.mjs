import test from 'node:test';
import assert from 'node:assert/strict';
import { echeancierPrevisionnel } from '../js/moteur.js';
import { parseEcheancierTexte, parseMontant, detecterNature } from '../js/view-echeancier.js';
import { construireSituation, parserReponseApi, simulerViaApi, corrigerTotale, EXPRESSIONS } from '../js/api-officielle.js';
import { parserResultatsMoteur } from '../js/moteur-officiel.js';

test('échéancier trimestriel = 4 prélèvements dont le total == cotisations', () => {
  const ech = echeancierPrevisionnel(10000.01, 2026);
  assert.equal(ech.length, 4);
  const somme = ech.reduce((s, e) => s + e.montant, 0);
  assert.ok(Math.abs(somme - 10000.01) < 0.02);
});

test('parseMontant gère les formats FR', () => {
  assert.equal(parseMontant('1 234,56'), 1234.56);
  assert.equal(parseMontant('950.00'), 950);
  assert.equal(parseMontant('-12,50'), -12.5);
});

test('detecterNature reconnaît les natures usuelles', () => {
  assert.equal(detecterNature('Cotisation maladie maternité'), 'Maladie-maternité');
  assert.equal(detecterNature('Retraite complémentaire CIPAV'), 'Retraite complémentaire');
  assert.equal(detecterNature('CSG'), 'CSG');
  assert.equal(detecterNature('ligne sans rapport'), null);
});

test('parseEcheancierTexte classe N et N-1', () => {
  const texte = [
    'Échéancier de paiement 2025',
    'Régularisation cotisations 2024 : 1 250,00 €',
    'Cotisation maladie provisionnelle 2025 650,00 €',
    'CSG provisionnelle 2025 388,00 €',
    'Total à payer 2 288,00 €',
  ].join('\n');
  const { lignes, avertissements } = parseEcheancierTexte(texte, 2025);
  assert.equal(avertissements.length, 0);
  assert.equal(lignes.length, 3);
  const reg = lignes.find((l) => l.nature === 'Autre cotisation');
  assert.equal(reg.rattachement, 'N-1');
  assert.equal(reg.montant, 1250);
  const maladie = lignes.find((l) => l.nature === 'Maladie-maternité');
  assert.equal(maladie.rattachement, 'N');
  assert.equal(maladie.montant, 650);
});

test('parseEcheancierTexte signale un texte vide', () => {
  const { lignes, avertissements } = parseEcheancierTexte('   ', 2025);
  assert.equal(lignes.length, 0);
  assert.equal(avertissements.length, 1);
});

test('construireSituation mappe toutes les options IR vers la situation publicodes', () => {
  const s = construireSituation({
    chiffreAffaires: 80000,
    charges: 20000,
    activite: 'liberale',
    imposition: 'IR',
    dateCreation: '15/03/2024',
    acre: true,
  });
  assert.equal(s["entreprise . chiffre d'affaires"], '80000 €/an');
  assert.equal(s['entreprise . charges'], '20000 €/an');
  assert.equal(s['entreprise . activité'], "'libérale'");
  assert.equal(s['entreprise . imposition'], "'IR'");
  assert.equal(s['entreprise . date de création'], '15/03/2024');
  assert.equal(s['indépendant . cotisations et contributions . cotisations . exonérations . Acre'], 'oui');
  assert.equal(s['dirigeant . rémunération . totale'], undefined);
});

test('construireSituation à l’IS pilote par la rémunération du dirigeant (pas de CA/charges)', () => {
  const s = construireSituation({
    chiffreAffaires: 80000,
    charges: 20000,
    remuneration: 60000,
    activite: 'commerciale',
    imposition: 'IS',
    acre: false,
  });
  assert.equal(s['entreprise . imposition'], "'IS'");
  assert.equal(s['dirigeant . rémunération . totale'], '60000 €/an');
  assert.equal(s["entreprise . chiffre d'affaires"], undefined);
  assert.equal(s['entreprise . charges'], undefined);
});

test('construireSituation sans date de création ni ACRE', () => {
  const s = construireSituation({ chiffreAffaires: 0, activite: 'artisanale', imposition: 'IR', acre: false });
  assert.equal(s['entreprise . date de création'], undefined);
  assert.equal(s['indépendant . cotisations et contributions . cotisations . exonérations . Acre'], 'non');
  assert.equal(s['entreprise . activité'], "'artisanale'");
});

test('construireSituation gère les options avancées (charges, catégorie juridique, SIREN, conjoint, JSON)', () => {
  const s = construireSituation({
    chiffreAffaires: 100000,
    charges: 30000,
    categorieJuridique: 'EURL',
    siren: '123456789',
    conjointCollaborateur: true,
    acre: false,
    situationAvancee: '{"entreprise . zone": "ZRR"}',
  });
  assert.equal(s['entreprise . charges'], '30000 €/an');
  assert.equal(s['entreprise . catégorie juridique'], "'EURL'");
  assert.equal(s['entreprise . SIREN'], '123456789');
  assert.equal(s['indépendant . conjoint collaborateur'], 'oui');
  assert.equal(s['entreprise . zone'], 'ZRR');
});

test('parserReponseApi extrait les montants dans l’ordre des expressions', () => {
  const fake = EXPRESSIONS.map((e, i) => ({ nodeValue: (i + 1) * 100 }));
  const { lignes, total, infos } = parserReponseApi(fake);
  assert.equal(total, 100);
  assert.equal(lignes.length, EXPRESSIONS.length - 1 - infos.length);
  assert.equal(infos.length, 4);
  assert.equal(lignes[0].montant, 200);
  assert.equal(lignes[0].nature, 'Maladie-maternité');
});

test('parserReponseApi rejette une réponse invalide', () => {
  assert.throws(() => parserReponseApi({ foo: 1 }));
});

test('corrigerTotale ajuste la rémunération totale vers le net cible', () => {
  assert.equal(corrigerTotale(58000, 40000, 45000), 63000);
  assert.equal(corrigerTotale(58000, 45000, 45000), 58000);
  assert.equal(corrigerTotale(1000, 2000, 0), 0);
});

test('parserResultatsMoteur sépare total, lignes et infos', () => {
  const valeurs = EXPRESSIONS.map((e, i) => (i + 1) * 100);
  const r = parserResultatsMoteur(valeurs);
  assert.equal(r.total, 100);
  assert.equal(r.source, 'moteur-officiel');
  assert.equal(r.infos.length, 4);
  assert.equal(r.lignes[0].nature, 'Maladie-maternité');
  assert.equal(r.lignes[0].montant, 200);
});

test('simulerViaApi réessaie après un 429 puis réussit', async () => {
  const appels = [];
  const fetchImpl = async () => {
    appels.push(1);
    if (appels.length < 3) {
      return { ok: false, status: 429, headers: { get: () => '0' } };
    }
    return { ok: true, json: async () => EXPRESSIONS.map((e, i) => ({ nodeValue: (i + 1) * 10 })) };
  };
  const res = await simulerViaApi({ chiffreAffaires: 50000, activite: 'commerciale', imposition: 'IR', acre: false }, { fetchImpl, maxRetries: 3, delaiBaseMs: 1 });
  assert.equal(appels.length, 3);
  assert.equal(res.source, 'api');
  assert.equal(res.tentatives, 3);
  assert.equal(res.total, 10);
});

test('simulerViaApi échoue proprement après épuisement des retries sur 429', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, headers: { get: () => null } });
  await assert.rejects(
    simulerViaApi({ chiffreAffaires: 50000 }, { fetchImpl, maxRetries: 2, delaiBaseMs: 1 }),
    /429/
  );
});
