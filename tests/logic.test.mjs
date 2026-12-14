import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCotisations, echeancierPrevisionnel } from '../js/moteur.js';
import { parseEcheancierTexte, parseMontant, detecterNature } from '../js/view-echeancier.js';
import { construireSituation, parserReponseApi, simulerViaApi, EXPRESSIONS } from '../js/api-officielle.js';

test('calcul cotisations commerçant 2025, revenu 60000', () => {
  const r = calculerCotisations({ revenu: 60000, regime: 'commercant', annee: 2025, acre: false });
  assert.equal(r.pass, 47100);
  const maladie = r.lignes.find((l) => l.code === 'maladie');
  assert.equal(maladie.montant, 3900);
  const rb1 = r.lignes.find((l) => l.code === 'retraite_base_t1');
  assert.ok(Math.abs(rb1.montant - 47100 * 0.1775) < 0.01);
  const rb2 = r.lignes.find((l) => l.code === 'retraite_base_t2');
  assert.ok(Math.abs(rb2.montant - (60000 - 47100) * 0.006) < 0.01);
  const csg = r.lignes.find((l) => l.code === 'csg_crds');
  assert.ok(Math.abs(csg.montant - 60000 * 0.097) < 0.01);
  assert.ok(r.total > 0);
  const somme = r.lignes.reduce((s, l) => s + l.montant, 0);
  assert.ok(Math.abs(somme - r.total) < 0.02);
});

test('ACRE divise par deux les cotisations (hors CSG/CRDS)', () => {
  const sans = calculerCotisations({ revenu: 40000, regime: 'commercant', annee: 2025, acre: false });
  const avec = calculerCotisations({ revenu: 40000, regime: 'commercant', annee: 2025, acre: true });
  const csgSans = sans.lignes.find((l) => l.code === 'csg_crds').montant;
  const csgAvec = avec.lignes.find((l) => l.code === 'csg_crds').montant;
  assert.equal(csgSans, csgAvec);
  const malSans = sans.lignes.find((l) => l.code === 'maladie').montant;
  const malAvec = avec.lignes.find((l) => l.code === 'maladie').montant;
  assert.ok(Math.abs(malAvec - malSans / 2) < 0.01);
});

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

test('construireSituation mappe toutes les options vers la situation publicodes', () => {
  const s = construireSituation({
    chiffreAffaires: 80000,
    activite: 'liberale',
    imposition: 'IS',
    dateCreation: '15/03/2024',
    acre: true,
  });
  assert.equal(s["entreprise . chiffre d'affaires"], '80000 €/an');
  assert.equal(s['entreprise . activité'], "'libérale'");
  assert.equal(s['entreprise . imposition'], "'IS'");
  assert.equal(s['entreprise . date de création'], '15/03/2024');
  assert.equal(s['indépendant . cotisations et contributions . cotisations . exonérations . Acre'], 'oui');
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
  assert.equal(infos.length, 2);
  assert.equal(lignes[0].montant, 200);
  assert.equal(lignes[0].nature, 'Maladie-maternité');
});

test('parserReponseApi rejette une réponse invalide', () => {
  assert.throws(() => parserReponseApi({ foo: 1 }));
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
