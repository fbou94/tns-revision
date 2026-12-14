import { h, panel, table, alert, empty } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { fmtEUR } from './moteur.js';

const MOTS_NATURE = [
  [/maladie|maternit/i, 'Maladie-maternité'],
  [/retraite de base|base/i, 'Retraite de base'],
  [/retraite compl|complémentaire|cipav|rci/i, 'Retraite complémentaire'],
  [/invalidit|décès|deces/i, 'Invalidité-décès'],
  [/csg/i, 'CSG'],
  [/crds/i, 'CRDS'],
  [/formation/i, 'Formation professionnelle'],
  [/allocations familiales/i, 'Allocations familiales'],
];

export function parseMontant(texte) {
  const m = texte.replace(/[\s\u00A0]/g, '').replace(',', '.');
  const n = parseFloat(m);
  return Number.isFinite(n) ? n : null;
}

export function detecterNature(ligne) {
  for (const [re, label] of MOTS_NATURE) if (re.test(ligne)) return label;
  return null;
}

export function detecterRattachement(ligne, anneeRevision) {
  if (/régularisation|regularisation/i.test(ligne)) return 'N-1';
  const anneeN1 = String((anneeRevision || new Date().getFullYear()) - 1);
  if (ligne.includes(anneeN1) && /cotisation|dues|montant/i.test(ligne)) return 'N-1';
  if (/provision/i.test(ligne)) return 'N';
  return 'N';
}

const RE_MONTANT = /(?<!\d)(-?\d{1,3}(?:[ \u00A0]\d{3})+[.,]\d{2}|-?\d+[.,]\d{2})\s*(?:€|EUR|euros)?/g;

export function parseEcheancierTexte(texte, anneeRevision) {
  const lignes = [];
  const avertissements = [];
  const lignesBrutes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  for (const brut of lignesBrutes) {
    const montants = [...brut.matchAll(RE_MONTANT)].map((m) => parseMontant(m[1]));
    if (!montants.length) continue;
    if (/total|à payer|solde|reste/i.test(brut) && !detecterNature(brut)) continue;
    const nature = detecterNature(brut) || 'Autre cotisation';
    const montant = montants[montants.length - 1];
    lignes.push({
      brut,
      nature,
      rattachement: detecterRattachement(brut, anneeRevision),
      montant: Math.round(montant * 100) / 100,
    });
  }

  if (!lignes.length) {
    avertissements.push('Aucune ligne de cotisation reconnue dans le texte extrait.');
  }
  return { lignes, avertissements };
}

async function extraireTextePdf(file) {
  const pdfjs = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.mjs';
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buf }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((it) => it.str).join(' '));
  }
  return pages.join('\n');
}

export function renderEcheancier(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) {
    container.append(panel('Échéancier URSSAF', '', empty('Sélectionnez un dossier client.')));
    return;
  }

  const zone = h('div', { class: 'dropzone', id: 'dz' },
    h('p', {}, 'Glissez-déposez l’échéancier URSSAF (PDF) ici, ou cliquez pour choisir un fichier.'),
    h('p', { class: 'muted' }, 'Extraction du texte embarquée (pdf.js) — pas d’OCR : un PDF scanné (image) ne pourra pas être lu.'));
  const input = h('input', { type: 'file', accept: 'application/pdf', id: 'pdf-input', hidden: true });
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('over');
    const f = e.dataTransfer.files[0];
    if (f) traiter(f);
  });
  input.addEventListener('change', () => { if (input.files[0]) traiter(input.files[0]); });

  const statut = h('div', { id: 'ech-statut' });
  const resultats = h('div', { id: 'ech-resultats' });

  async function traiter(file) {
    statut.replaceChildren(alert('Lecture du PDF en cours…', 'info'));
    resultats.replaceChildren();
    try {
      const texte = await extraireTextePdf(file);
      if (texte.replace(/\s/g, '').length < 20) {
        statut.replaceChildren(alert('Le PDF ne contient pas de texte exploitable : il s’agit probablement d’un scan (image). L’OCR n’est pas utilisé volontairement. Fournissez le PDF natif généré par l’espace URSSAF.', 'error'));
        return;
      }
      const { lignes, avertissements } = parseEcheancierTexte(texte, d.anneeRevision);
      majDossier(d.id, { echeancier: lignes });
      statut.replaceChildren(
        ...avertissements.map((a) => alert(a, 'error')),
        alert(`${lignes.length} ligne(s) de cotisation reconnue(s) — enregistrées dans le dossier.`, 'info'));
      afficher();
      onChange();
    } catch (err) {
      statut.replaceChildren(alert(`Échec de la lecture du PDF : ${err.message}`, 'error'));
    }
  }

  function afficher() {
    const lignes = d.echeancier || getDossierActif().echeancier;
    if (!lignes.length) { resultats.replaceChildren(empty('Aucune donnée d’échéancier pour ce dossier.')); return; }
    const rows = lignes.map((l) => ({
      nature: l.nature,
      rattachement: h('span', { class: `badge ${l.rattachement === 'N-1' ? 'n1' : 'n'}` }, l.rattachement === 'N-1' ? `N-1 (${d.anneeRevision - 1})` : `N (${d.anneeRevision})`),
      montant: fmtEUR(l.montant),
      brut: h('span', { class: 'mono muted' }, l.brut.slice(0, 80)),
    }));
    const total = lignes.reduce((s, l) => s + l.montant, 0);
    rows.push({ class: 'total', nature: 'Total', rattachement: '', montant: fmtEUR(total), brut: '' });
    resultats.replaceChildren(panel(`Échéancier analysé — révision ${d.anneeRevision}`,
      'Les cotisations sont classées par nature et par année de rattachement (N = exercice en cours, N-1 = régularisation de l’exercice précédent).',
      table([{ key: 'nature', label: 'Nature' }, { key: 'rattachement', label: 'Rattachement' }, { key: 'montant', label: 'Montant', num: true }, { key: 'brut', label: 'Ligne source' }], rows)));
  }

  container.append(
    panel('Échéancier URSSAF (PDF)', `Dossier : ${d.nom} — révision ${d.anneeRevision}.`, zone, input, statut),
    resultats);
  afficher();
}
