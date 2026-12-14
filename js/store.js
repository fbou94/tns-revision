const KEY = 'ie-tns-revision-v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { dossiers: [], actif: null };
    const data = JSON.parse(raw);
    if (!Array.isArray(data.dossiers)) data.dossiers = [];
    return data;
  } catch {
    return { dossiers: [], actif: null };
  }
}

function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function getState() {
  return load();
}

export function getDossierActif() {
  const state = load();
  return state.dossiers.find((d) => d.id === state.actif) || null;
}

export function setActif(id) {
  const state = load();
  state.actif = id;
  save(state);
}

export function creerDossier(d) {
  const state = load();
  const dossier = {
    id: crypto.randomUUID(),
    nom: d.nom || 'Nouveau client',
    siren: d.siren || '',
    regime: d.regime || d.activite || 'commerciale',
    activite: d.activite || d.regime || 'commerciale',
    anneeRevision: d.anneeRevision || new Date().getFullYear() - 1,
    revenu: d.revenu || 0,
    remuneration: d.remuneration ?? null,
    activite: d.activite || 'commerciale',
    imposition: d.imposition || 'IR',
    categorieJuridique: d.categorieJuridique || 'EI',
    dateCreation: d.dateCreation || '',
    charges: d.charges ?? null,
    conjointCollaborateur: !!d.conjointCollaborateur,
    situationAvancee: d.situationAvancee || '',
    acre: !!d.acre,
    retraiteComplementaireTaux: d.retraiteComplementaireTaux ?? null,
    echeancier: [],
    compta: { provisions: [], reglements: [] },
    prevision: { revenu: 0 },
    createdAt: new Date().toISOString(),
  };
  state.dossiers.push(dossier);
  state.actif = dossier.id;
  save(state);
  return dossier;
}

export function majDossier(id, patch) {
  const state = load();
  const d = state.dossiers.find((x) => x.id === id);
  if (!d) return null;
  Object.assign(d, patch);
  save(state);
  return d;
}

export function supprimerDossier(id) {
  const state = load();
  state.dossiers = state.dossiers.filter((x) => x.id !== id);
  if (state.actif === id) state.actif = state.dossiers[0]?.id || null;
  save(state);
}

export function exportDossier(id) {
  const d = load().dossiers.find((x) => x.id === id);
  return d ? JSON.stringify(d, null, 2) : null;
}

export function importDossier(json) {
  const d = JSON.parse(json);
  if (!d || typeof d !== 'object' || !d.nom) throw new Error('Fichier invalide');
  const state = load();
  d.id = crypto.randomUUID();
  d.createdAt = new Date().toISOString();
  state.dossiers.push(d);
  state.actif = d.id;
  save(state);
  return d;
}
