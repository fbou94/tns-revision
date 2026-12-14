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

export const EXPRESSIONS = [
  { rule: 'indépendant . cotisations et contributions', label: 'Total cotisations et contributions' },
  { rule: 'indépendant . cotisations et contributions . cotisations . maladie-maternité', label: 'Maladie-maternité' },
  { rule: 'indépendant . cotisations et contributions . cotisations . allocations familiales', label: 'Allocations familiales' },
  { rule: 'indépendant . cotisations et contributions . cotisations . retraite . base', label: 'Retraite de base' },
  { rule: 'indépendant . cotisations et contributions . cotisations . retraite . complémentaire', label: 'Retraite complémentaire' },
  { rule: 'indépendant . cotisations et contributions . cotisations . invalidité et décès', label: 'Invalidité-décès' },
  { rule: 'indépendant . cotisations et contributions . CSG-CRDS', label: 'CSG-CRDS' },
  { rule: 'indépendant . cotisations et contributions . contribution à la formation professionnelle', label: 'Formation professionnelle' },
];

export function construireSituation(inputs) {
  const situation = {
    'entreprise . chiffre d\'affaires': `${Math.max(0, Math.round(inputs.chiffreAffaires || 0))} €/an`,
    'entreprise . activité': (ACTIVITES[inputs.activite] || ACTIVITES.commerciale).valeur,
    'entreprise . imposition': (IMPOSITIONS[inputs.imposition] || IMPOSITIONS.IR).valeur,
    'indépendant . cotisations et contributions . cotisations . exonérations . Acre': inputs.acre ? 'oui' : 'non',
  };
  if (inputs.dateCreation) {
    situation['entreprise . date de création'] = inputs.dateCreation;
  }
  return situation;
}

export function parserReponseApi(json) {
  const valeurs = Array.isArray(json) ? json : json?.evaluations;
  if (!Array.isArray(valeurs)) throw new Error('Réponse API inattendue');
  const lignes = EXPRESSIONS.map((e, i) => ({
    code: e.rule,
    nature: e.label,
    montant: Math.round((valeurs[i]?.nodeValue || 0) * 100) / 100,
  }));
  const total = lignes[0]?.montant ?? 0;
  return { lignes: lignes.slice(1), total };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function simulerViaApi(inputs, { fetchImpl = fetch, maxRetries = 3, delaiBaseMs = 1000 } = {}) {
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
      const { lignes, total } = parserReponseApi(json);
      return { lignes, total, source: 'api', tentatives: tentative + 1 };
    }
    dernierStatut = resp.status;
    if (resp.status === 429 && tentative < maxRetries) {
      const retryAfter = parseInt(resp.headers?.get?.('retry-after'), 10);
      const delai = Number.isFinite(retryAfter) ? retryAfter * 1000 : delaiBaseMs * 2 ** tentative;
      await sleep(delai);
      continue;
    }
    break;
  }
  const msg = dernierStatut === 429 ? 'API URSSAF saturée (HTTP 429, rate limit)' : `API URSSAF : HTTP ${dernierStatut}`;
  throw new Error(msg);
}
