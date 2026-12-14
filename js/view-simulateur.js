import { h, panel, table, alert, empty, toast } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { renderDossierActif } from './view-dossiers.js';
import { echeancierPrevisionnel, fmtEUR, fmtTaux } from './moteur.js';
import { construireSituation, ACTIVITES, IMPOSITIONS, CATEGORIES_JURIDIQUES } from './api-officielle.js';
import { simulerMoteurOfficiel, estimerTotalePourNetMoteur } from './moteur-officiel.js';

const CACHE_KEY = 'ie-api-cache-v1';

export function chargerCacheApi() {
  try { return new Map(JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')); } catch { return new Map(); }
}
function sauverCacheApi(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify([...cache].slice(-50))); } catch { /* stockage plein */ }
}

export function cleCache(dossierId, inputs) {
  return dossierId + '|' + JSON.stringify(construireSituation(inputs));
}

export function renderSimulateur(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) {
    container.append(panel('Simulateur de cotisations', '', empty('Créez ou sélectionnez un dossier client', 'Créer un dossier', () => document.querySelector('[data-view="dossiers"]').click())));
    return;
  }

  const ca = h('input', { type: 'number', id: 's-ca', min: '0', step: '100', value: String(d.revenu || '') });
  const remuneration = h('input', { type: 'number', id: 's-rem', min: '0', step: '100', value: String(d.remuneration ?? ''), placeholder: '0' });
  const activite = h('select', { id: 's-activite' },
    Object.entries(ACTIVITES).map(([k, v]) => h('option', { value: k, selected: k === (d.activite || 'commerciale') ? 'selected' : null }, v.label)));
  const imposition = h('select', { id: 's-imposition' },
    Object.entries(IMPOSITIONS).map(([k, v]) => h('option', { value: k, selected: k === (d.imposition || 'IR') ? 'selected' : null }, v.label)));
  const dateCreation = h('input', { type: 'date', id: 's-date', value: d.dateCreation || '' });
  const acre = h('input', { type: 'checkbox', id: 's-acre', checked: d.acre ? 'checked' : null });
  const charges = h('input', { type: 'number', id: 's-charges', min: '0', step: '100', value: String(d.charges ?? ''), placeholder: '0' });
  const catJur = h('select', { id: 's-catjur' },
    Object.entries(CATEGORIES_JURIDIQUES).map(([k, v]) => h('option', { value: k, selected: k === (d.categorieJuridique || 'EI') ? 'selected' : null }, v.label)));
  const siren = h('input', { type: 'text', id: 's-siren', maxlength: '9', value: d.siren || '', placeholder: '9 chiffres' });
  const conjoint = h('input', { type: 'checkbox', id: 's-conjoint', checked: d.conjointCollaborateur ? 'checked' : null });
  const avancee = h('textarea', { id: 's-avancee', rows: '3', placeholder: '{"entreprise . zone": "ZRR"} — toute règle publicodes du modèle officiel', style: 'width:100%;font-family:monospace;font-size:12px;padding:8px;border:1px solid var(--line);border-radius:8px' }, d.situationAvancee || '');

  const fieldCa = h('div', { class: 'field', id: 'f-ca' }, h('label', {}, 'Chiffre d’affaires annuel (€) — régime IR'), ca);
  const fieldCharges = h('div', { class: 'field', id: 'f-charges' }, h('label', {}, 'Charges professionnelles annuelles (€) — régime IR'), charges);
  const fieldRem = h('div', { class: 'field', id: 'f-rem' }, h('label', {}, 'Rémunération totale du dirigeant (€/an) — régime IS'), remuneration);
  function majChampsImposition() {
    const isIS = imposition.value === 'IS';
    fieldCa.style.display = isIS ? 'none' : '';
    fieldCharges.style.display = isIS ? 'none' : '';
    fieldRem.style.display = isIS ? '' : 'none';
    assistant.style.display = isIS ? '' : 'none';
  }
  imposition.addEventListener('change', majChampsImposition);

  const form = panel('Paramètres de la simulation',
    'Calcul effectué par le moteur officiel URSSAF embarqué dans le navigateur (publicodes + modele-ti, mêmes règles que mon-entreprise.urssaf.fr) : aucun appel réseau, aucun rate limit. En cas d’erreur de chargement, aucune estimation n’est affichée.',
    h('div', { class: 'form-grid' },
      fieldCa,
      fieldCharges,
      fieldRem,
      h('div', { class: 'field' }, h('label', {}, 'Nature de l’activité'), activite),
      h('div', { class: 'field' }, h('label', {}, 'Imposition'), imposition),
      h('div', { class: 'field' }, h('label', {}, 'Date de création de l’entreprise'), dateCreation),
      h('div', { class: 'field' }, h('label', {}, 'Catégorie juridique'), catJur),
      h('div', { class: 'field' }, h('label', {}, 'SIREN'), siren),
      h('div', { class: 'field' }, h('label', {}, 'Conjoint collaborateur'), conjoint)),
    h('details', { style: 'margin-top:14px' },
      h('summary', { class: 'muted', style: 'cursor:pointer' }, 'Situation avancée (JSON publicodes — toutes les règles du modèle officiel : zone ZRR, alsace-moselle, saisonnière, RSA… )'),
      avancee));

  const netInput = h('input', { type: 'number', id: 's-net', min: '0', step: '100', placeholder: 'ex. 40000' });
  const btnConvertir = h('button', { class: 'btn ghost' }, 'Calculer le brut social (moteur officiel)');
  btnConvertir.addEventListener('click', async () => {
    const net = parseFloat(netInput.value) || 0;
    if (net <= 0) { toast('Saisissez une rémunération nette positive', 'error'); return; }
    btnConvertir.disabled = true;
    try {
      const res = await estimerTotalePourNetMoteur(net, lireInputs());
      remuneration.value = String(Math.round(res.totale));
      toast(`Rémunération totale estimée : ${fmtEUR(res.totale)} (net visé ${fmtEUR(net)})`, 'ok');
    } catch (err) {
      toast(`Conversion impossible : ${err.message}`, 'error');
    } finally {
      btnConvertir.disabled = false;
    }
  });
  const assistant = panel('Assistant de saisie — rémunération dirigeant (IS)',
    'À l’IS, le simulateur attend la rémunération totale (total chargé / brut social). Indiquez la rémunération nette souhaitée : le moteur officiel calcule la totale correspondante.',
    h('div', { class: 'form-grid' },
      h('div', { class: 'field' }, h('label', {}, 'Rémunération nette souhaitée (€/an)'), netInput)),
    h('div', { class: 'actions' }, btnConvertir));

  const resultats = h('div', {});
  container.append(form, assistant, resultats);

  function lireInputs() {
    return {
      chiffreAffaires: parseFloat(ca.value) || 0,
      remuneration: parseFloat(remuneration.value) || 0,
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
    majDossier(d.id, { revenu: inputs.chiffreAffaires, remuneration: inputs.remuneration, activite: inputs.activite, imposition: inputs.imposition, dateCreation: dateCreation.value, acre: inputs.acre, charges: inputs.charges, categorieJuridique: inputs.categorieJuridique, conjointCollaborateur: inputs.conjointCollaborateur, situationAvancee: inputs.situationAvancee });
    resultats.replaceChildren(alert('Calcul par le moteur officiel URSSAF en cours…', 'info'));

    const cle = cleCache(d.id, inputs);
    const cache = chargerCacheApi();
    const enCache = cache.get(cle);
    let res;
    if (enCache) {
      res = enCache;
      toast('Résultat repris du cache (aucun appel API)', '');
    } else {
      try {
        res = await simulerMoteurOfficiel(inputs);
        cache.set(cle, res);
        sauverCacheApi(cache);
        toast('Calcul effectué par le moteur officiel URSSAF (publicodes modele-ti embarqué)', 'ok');
      } catch (err) {
        resultats.replaceChildren(panel('Échec du chargement du moteur officiel URSSAF',
          'Le moteur officiel (publicodes modele-ti via CDN) n’a pas pu être chargé. Vérifiez votre connexion, puis réessayez.',
          alert(`Erreur : ${err.message}`, 'error'),
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Réessayer'))));
        toast(`Moteur officiel indisponible : ${err.message}`, 'error');
        renderDossierActif();
        return;
      }
    }

    const total = res.total;
    const mensuel = Math.round((total / 12) * 100) / 100;
    const base = inputs.imposition === 'IS' ? inputs.remuneration : inputs.chiffreAffaires;
    const tauxEffectif = base > 0 ? total / base : 0;

    const cards = h('div', { class: 'cards' },
      h('div', { class: 'card' }, h('div', { class: 'label' }, 'Total annuel'), h('div', { class: 'value' }, fmtEUR(total)), h('div', { class: 'sub' }, 'Moteur officiel URSSAF embarqué')),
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
      panel('Détail par nature de cotisation', 'Répartition du total entre les différentes cotisations et contributions (moteur officiel URSSAF).',
        table([{ key: 'nature', label: 'Nature' }, { key: 'montant', label: 'Montant annuel', num: true }, { key: 'part', label: 'Part du total', num: true }], rows)),
      panel(`Échéancier prévisionnel ${d.anneeRevision}`, 'Prélèvements trimestriels URSSAF (5 fév. / 5 mai / 5 août / 5 nov.).',
        table([{ key: 'label', label: 'Échéance' }, { key: 'montant', label: 'Montant', num: true }], echRows)));
    renderDossierActif();
  }

  form.append(h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Calculer (moteur officiel URSSAF)')));

  majChampsImposition();
  const cleInitiale = cleCache(d.id, lireInputs());
  if (chargerCacheApi().has(cleInitiale)) {
    lancer();
  } else {
    resultats.replaceChildren(panel('Simulation prête',
      'Aucun calcul n’est lancé automatiquement. Cliquez sur « Calculer » ; le résultat est mis en cache.',
      empty('En attente de calcul', 'Calculer maintenant', lancer)));
  }
}
