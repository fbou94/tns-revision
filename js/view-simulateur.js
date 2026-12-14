import { h, panel, table, alert, empty, toast } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { renderDossierActif } from './view-dossiers.js';
import { calculerCotisations, echeancierPrevisionnel, fmtEUR, fmtTaux } from './moteur.js';
import { simulerViaApi, construireSituation, ACTIVITES, IMPOSITIONS, CATEGORIES_JURIDIQUES } from './api-officielle.js';

const CACHE_KEY = 'ie-api-cache-v1';

function chargerCache() {
  try { return new Map(JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')); } catch { return new Map(); }
}
function sauverCache(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify([...cache].slice(-50))); } catch { /* stockage plein */ }
}

export function renderSimulateur(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) {
    container.append(panel('Simulateur de cotisations', '', empty('Créez ou sélectionnez un dossier client', 'Créer un dossier', () => document.querySelector('[data-view="dossiers"]').click())));
    return;
  }

  let source = 'api';
  const segApi = h('button', { class: 'on', onclick: () => { source = 'api'; majSeg(); lancer(); } }, 'API officielle URSSAF');
  const segLocal = h('button', { onclick: () => { source = 'local'; majSeg(); lancer(); } }, 'Moteur local (hors ligne)');
  function majSeg() {
    segApi.classList.toggle('on', source === 'api');
    segLocal.classList.toggle('on', source === 'local');
  }

  const ca = h('input', { type: 'number', id: 's-ca', min: '0', step: '100', value: String(d.revenu || '') });
  const activite = h('select', { id: 's-activite' },
    Object.entries(ACTIVITES).map(([k, v]) => h('option', { value: k, selected: k === (d.activite || 'commerciale') ? 'selected' : null }, v.label)));
  const imposition = h('select', { id: 's-imposition' },
    Object.entries(IMPOSITIONS).map(([k, v]) => h('option', { value: k, selected: k === (d.imposition || 'IR') ? 'selected' : null }, v.label)));
  const dateCreation = h('input', { type: 'date', id: 's-date', value: d.dateCreation || '' });
  const acre = h('input', { type: 'checkbox', id: 's-acre', checked: d.acre ? 'checked' : null });
  const charges = h('input', { type: 'number', id: 's-charges', min: '0', step: '100', value: String(d.charges ?? '') , placeholder: '0' });
  const catJur = h('select', { id: 's-catjur' },
    Object.entries(CATEGORIES_JURIDIQUES).map(([k, v]) => h('option', { value: k, selected: k === (d.categorieJuridique || 'EI') ? 'selected' : null }, v.label)));
  const siren = h('input', { type: 'text', id: 's-siren', maxlength: '9', value: d.siren || '', placeholder: '9 chiffres' });
  const conjoint = h('input', { type: 'checkbox', id: 's-conjoint', checked: d.conjointCollaborateur ? 'checked' : null });
  const avancee = h('textarea', { id: 's-avancee', rows: '3', placeholder: '{"entreprise . zone": "ZRR"} — toute règle publicodes du modèle officiel', style: 'width:100%;font-family:monospace;font-size:12px;padding:8px;border:1px solid var(--line);border-radius:8px' }, d.situationAvancee || '');

  const form = panel('Paramètres de la simulation',
    'Source « API officielle » : requête en direct au moteur publicodes de mon-entreprise.urssaf.fr (toutes les options réglementaires). « Moteur local » : barèmes embarqués, fonctionne hors ligne.',
    h('div', { class: 'actions', style: 'margin:0 0 16px' }, h('div', { class: 'seg' }, segApi, segLocal)),
    h('div', { class: 'form-grid' },
      h('div', { class: 'field' }, h('label', {}, 'Chiffre d’affaires / revenu annuel (€)'), ca),
      h('div', { class: 'field' }, h('label', {}, 'Nature de l’activité'), activite),
      h('div', { class: 'field' }, h('label', {}, 'Imposition'), imposition),
      h('div', { class: 'field' }, h('label', {}, 'Date de création de l’entreprise'), dateCreation),
      h('div', { class: 'field' }, h('label', {}, 'Charges professionnelles annuelles (€)'), charges),
      h('div', { class: 'field' }, h('label', {}, 'Catégorie juridique'), catJur),
      h('div', { class: 'field' }, h('label', {}, 'SIREN'), siren),
      h('div', { class: 'field' }, h('label', {}, 'Conjoint collaborateur'), conjoint)),
    h('details', { style: 'margin-top:14px' },
      h('summary', { class: 'muted', style: 'cursor:pointer' }, 'Situation avancée (JSON publicodes — toutes les règles du modèle officiel : zone ZRR, alsace-moselle, saisonnière, RSA… )'),
      avancee));

  const resultats = h('div', {});
  container.append(form, resultats);

  function lireInputs() {
    return {
      chiffreAffaires: parseFloat(ca.value) || 0,
      activite: activite.value,
      imposition: imposition.value,
      dateCreation: dateCreation.value ? `${dateCreation.value.split('-').reverse().join('/')}` : null,
      acre: acre.checked,
      charges: charges.value === '' ? null : parseFloat(charges.value) || 0,
      categorieJuridique: catJur.value,
      siren: siren.value.trim(),
      conjointCollaborateur: conjoint.checked,
      situationAvancee: avancee.value.trim(),
    };
  }

  async function lancer() {
    const inputs = lireInputs();
    if (inputs.situationAvancee) {
      try { JSON.parse(inputs.situationAvancee); } catch (e) {
        toast(`Situation avancée invalide (JSON) : ${e.message}`, 'error');
        return;
      }
    }
    majDossier(d.id, { revenu: inputs.chiffreAffaires, activite: inputs.activite, imposition: inputs.imposition, dateCreation: dateCreation.value, acre: inputs.acre, charges: inputs.charges, categorieJuridique: inputs.categorieJuridique, conjointCollaborateur: inputs.conjointCollaborateur, situationAvancee: inputs.situationAvancee });
    if (source === 'local' && d.anneeRevision >= 2026) {
      toast('Attention : le moteur local embarque les barèmes 2025 (avant la réforme de l’assiette 2026). Préférez l’API officielle pour 2026.', 'error');
    }
    resultats.replaceChildren(alert('Calcul en cours…', 'info'));

    let res;
    if (source === 'api') {
      const cle = d.id + '|' + JSON.stringify(construireSituation(inputs));
      const cache = chargerCache();
      const enCache = cache.get(cle);
      if (enCache) {
        res = enCache;
        toast('Résultat repris du cache local (aucun appel API)', '');
      } else {
        try {
          res = await simulerViaApi(inputs);
          cache.set(cle, res);
          sauverCache(cache);
          toast('Calcul effectué via l’API officielle URSSAF', 'ok');
        } catch (err) {
          toast(`API officielle indisponible (${err.message}) — repli sur le moteur local embarqué`, 'error');
          source = 'local'; majSeg();
          res = calculerCotisations({ revenu: inputs.chiffreAffaires, regime: inputs.activite === 'liberale' ? 'liberal' : 'commercant', annee: d.anneeRevision, acre: inputs.acre });
          res.source = 'local';
        }
      }
    } else {
      res = calculerCotisations({ revenu: inputs.chiffreAffaires, regime: inputs.activite === 'liberale' ? 'liberal' : 'commercant', annee: d.anneeRevision, acre: inputs.acre });
      res.source = 'local';
    }

    const total = res.total;
    const mensuel = Math.round((total / 12) * 100) / 100;
    const tauxEffectif = inputs.chiffreAffaires > 0 ? total / inputs.chiffreAffaires : 0;

    const cards = h('div', { class: 'cards' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Total annuel'), h('div', { class: 'value' }, fmtEUR(total)), h('div', { class: 'sub' }, res.source === 'api' ? 'API officielle URSSAF' : 'Moteur local (barèmes 2025)')),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Mensualisé'), h('div', { class: 'value' }, fmtEUR(mensuel))),
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Taux effectif'), h('div', { class: 'value' }, fmtTaux(tauxEffectif))),
      ...(res.infos || []).map((i) => h('div', { class: 'card' }, h('div', { class: 'label' }, i.nature), h('div', { class: 'value', style: 'font-size:18px' }, fmtEUR(i.montant)))));

    const rows = res.lignes.map((l) => ({
      nature: l.nature,
      montant: fmtEUR(l.montant),
      part: total > 0 ? fmtTaux(l.montant / total) : '—',
    }));
    rows.push({ class: 'total', nature: 'Total', montant: fmtEUR(total), part: '100 %' });

    const ech = echeancierPrevisionnel(total, d.anneeRevision);
    const echRows = ech.map((e) => ({ label: e.label, montant: fmtEUR(e.montant) }));
    echRows.push({ class: 'total', label: 'Total', montant: fmtEUR(total) });

    resultats.replaceChildren(
      cards,
      panel('Détail par nature de cotisation', 'Répartition du total entre les différentes cotisations et contributions.',
        table([{ key: 'nature', label: 'Nature' }, { key: 'montant', label: 'Montant annuel', num: true }, { key: 'part', label: 'Part du total', num: true }], rows)),
      panel(`Échéancier prévisionnel ${d.anneeRevision}`, 'Prélèvements trimestriels URSSAF (5 fév. / 5 mai / 5 août / 5 nov.).',
        table([{ key: 'label', label: 'Échéance' }, { key: 'montant', label: 'Montant', num: true }], echRows)));
    renderDossierActif();
  }

  form.append(h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Calculer les cotisations')));

  const inputsInitiaux = lireInputs();
  const cleInitiale = d.id + '|' + JSON.stringify(construireSituation(inputsInitiaux));
  const enCache = chargerCache().has(cleInitiale);
  if (source === 'local' || enCache) {
    lancer();
  } else {
    resultats.replaceChildren(panel('Simulation prête',
      'Aucun appel à l’API URSSAF n’est lancé automatiquement (évite les erreurs 429). Cliquez sur « Calculer les cotisations » pour appeler le moteur officiel ; le résultat est ensuite mis en cache.',
      empty('En attente de calcul', 'Calculer maintenant', lancer)));
  }
}
