export const API_URL = 'https://mon-entreprise.urssaf.fr/api/v1/modeles/ti/evaluate';

export const ACTIVITES = {
  commerciale: { label: 'Commerciale / industrielle', valeur: "'commerciale'" },
  artisanale: { label: 'Artisanale', valeur: "'artisanale'" },
  liberale: { label: 'Libérale', valeur: "'libérale'" },
};

export const IMPOSITIONS = {
  IR: { label: 'Impôt sur le revenu (IR)', valeur: "'IR'" },
  IS: { label: 'Impôt sur les sociétés (IS)', valeur: "'IS'" },
};

export const CATEGORIES_JURIDIQUES = {
  EI: { label: 'Entreprise individuelle (EI)', valeur: "'EI'" },
  EURL: { label: 'EURL (gérant majoritaire)', valeur: "'EURL'" },
};

export const EXPRESSIONS = [
  { rule: 'indépendant . cotisations et contributions', label: 'Total cotisations et contributions' },
  { rule: 'indépendant . cotisations et contributions . cotisations . maladie-maternité', label: 'Maladie-maternité' },
  { rule: 'indépendant . cotisations et contributions . cotisations . indemnités journalières', label: 'Indemnités journalières' },
  { rule: 'dirigeant . indépendant . revenu professionnel', label: 'Revenu professionnel retenu', info: true },
  { rule: 'indépendant . revenu brut', label: 'Revenu brut social (assiette)', info: true },
  { rule: 'dirigeant . rémunération . nette', label: 'Rémunération nette du dirigeant', info: true },
  { rule: 'indépendant . cotisations et contributions . Urssaf', label: 'Cotisations recouvrées par l’Urssaf', info: true },
  { rule: 'indépendant . cotisations et contributions . cotisations . allocations familiales', label: 'Allocations familiales' },
  { rule: 'indépendant . cotisations et contributions . cotisations . retraite . base', label: 'Retraite de base' },
  { rule: 'indépendant . cotisations et contributions . cotisations . retraite . complémentaire', label: 'Retraite complémentaire' },
  { rule: 'indépendant . cotisations et contributions . cotisations . invalidité et décès', label: 'Invalidité-décès' },
  { rule: 'indépendant . cotisations et contributions . CSG-CRDS', label: 'CSG-CRDS' },
  { rule: 'indépendant . cotisations et contributions . contribution à la formation professionnelle', label: 'Formation professionnelle' },
];

export function construireSituation(inputs) {
  const imposition = (IMPOSITIONS[inputs.imposition] || IMPOSITIONS.IR).valeur;
  const situation = {
    'entreprise . activité': (ACTIVITES[inputs.activite] || ACTIVITES.commerciale).valeur,
    'entreprise . imposition': imposition,
    'entreprise . catégorie juridique': (CATEGORIES_JURIDIQUES[inputs.categorieJuridique] || CATEGORIES_JURIDIQUES.EI).valeur,
    'indépendant . cotisations et contributions . cotisations . exonérations . Acre': inputs.acre ? 'oui' : 'non',
    'indépendant . conjoint collaborateur': inputs.conjointCollaborateur ? 'oui' : 'non',
  };
  if (imposition === "'IS'") {
    situation['dirigeant . rémunération . totale'] = `${Math.max(0, Math.round(inputs.remuneration || 0))} €/an`;
  } else {
    situation['entreprise . chiffre d\'affaires'] = `${Math.max(0, Math.round(inputs.chiffreAffaires || 0))} €/an`;
    if (inputs.charges != null && inputs.charges !== '') {
      situation['entreprise . charges'] = `${Math.max(0, Math.round(inputs.charges))} €/an`;
    }
  }
  if (inputs.dateCreation) {
    situation['entreprise . date de création'] = inputs.dateCreation;
  }
  if (inputs.siren) {
    situation['entreprise . SIREN'] = inputs.siren;
  }
  if (inputs.situationAvancee) {
    const avancee = typeof inputs.situationAvancee === 'string' ? JSON.parse(inputs.situationAvancee) : inputs.situationAvancee;
    Object.assign(situation, avancee);
  }
  return situation;
}

export function parserReponseApi(json) {
  const valeurs = Array.isArray(json) ? json : json?.evaluations;
  if (!Array.isArray(valeurs)) throw new Error('Réponse API inattendue');
  const toutes = EXPRESSIONS.map((e, i) => ({
    code: e.rule,
    nature: e.label,
    info: !!e.info,
    montant: Math.round((valeurs[i]?.nodeValue || 0) * 100) / 100,
  }));
  const total = toutes[0]?.montant ?? 0;
  return {
    total,
    lignes: toutes.slice(1).filter((l) => !l.info),
    infos: toutes.slice(1).filter((l) => l.info),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function simulerViaApi(inputs, { fetchImpl = fetch, maxRetries = 1, delaiBaseMs = 2000 } = {}) {
  const body = {
    expressions: EXPRESSIONS.map((e) => e.rule),
    situation: construireSituation(inputs),
  };
  let dernierStatut = null;
  for (let tentative = 0; tentative <= maxRetries; tentative++) {
    const resp = await fetchImpl(API_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (resp.ok) {
      const json = await resp.json();
      const { lignes, total, infos } = parserReponseApi(json);
      return { lignes, total, infos, source: 'api', tentatives: tentative + 1 };
    }
    dernierStatut = resp.status;
    if (resp.status === 429 && tentative < maxRetries) {
      const retryAfter = parseInt(resp.headers?.get?.('retry-after'), 10);
      const delai = Math.min(Number.isFinite(retryAfter) ? retryAfter * 1000 : delaiBaseMs * 2 ** tentative, 10000);
      await sleep(delai);
      continue;
    }
    break;
  }
  const msg = dernierStatut === 429 ? 'API URSSAF saturée (HTTP 429, rate limit)' : `API URSSAF : HTTP ${dernierStatut}`;
  throw new Error(msg);
}

const REGLES_CONVERSION = ['dirigeant . rémunération . totale', 'dirigeant . rémunération . nette'];

async function evaluerExpressions(situation, fetchImpl, maxRetries, delaiBaseMs) {
  let dernierStatut = null;
  for (let tentative = 0; tentative <= maxRetries; tentative++) {
    const resp = await fetchImpl(API_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ expressions: REGLES_CONVERSION, situation }),
    });
    if (resp.ok) return await resp.json();
    dernierStatut = resp.status;
    if (resp.status === 429 && tentative < maxRetries) {
      const retryAfter = parseInt(resp.headers?.get?.('retry-after'), 10);
      await sleep(Math.min(Number.isFinite(retryAfter) ? retryAfter * 1000 : delaiBaseMs * 2 ** tentative, 10000));
      continue;
    }
    break;
  }
  throw new Error(dernierStatut === 429 ? 'API URSSAF saturée (HTTP 429, rate limit)' : `API URSSAF : HTTP ${dernierStatut}`);
}

export function corrigerTotale(totale1, net1, netCible) {
  return Math.max(0, Math.round((totale1 + (netCible - net1)) * 100) / 100);
}

export async function estimerTotalePourNet(netCible, inputs, { fetchImpl = fetch, maxRetries = 1, delaiBaseMs = 2000 } = {}) {
  const base = construireSituation({ ...inputs, imposition: 'IS' });
  const totale1 = Math.max(1, Math.round(netCible * 1.45));
  const r1 = await evaluerExpressions({ ...base, 'dirigeant . rémunération . totale': `${totale1} €/an` }, fetchImpl, maxRetries, delaiBaseMs);
  const net1 = r1[1]?.nodeValue || 0;
  const totale2 = corrigerTotale(totale1, net1, netCible);
  if (Math.abs(net1 - netCible) < 1) return { totale: totale1, net: net1, appels: 1 };
  const r2 = await evaluerExpressions({ ...base, 'dirigeant . rémunération . totale': `${totale2} €/an` }, fetchImpl, maxRetries, delaiBaseMs);
  return { totale: totale2, net: r2[1]?.nodeValue || 0, appels: 2 };
}
