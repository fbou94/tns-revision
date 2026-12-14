import { h, panel, table, empty } from './ui.js';
import { getState, creerDossier, setActif, supprimerDossier, getDossierActif } from './store.js';
import { ACTIVITES } from './api-officielle.js';

export function renderDossiers(container, onChange) {
  container.replaceChildren();
  const state = getState();

  const nom = h('input', { type: 'text', placeholder: 'Nom du client (ex. SARL Dupont)', id: 'f-nom' });
  const siren = h('input', { type: 'text', placeholder: 'SIREN (9 chiffres)', id: 'f-siren', maxlength: '9' });
  const regime = h('select', { id: 'f-regime' },
    Object.entries(ACTIVITES).map(([k, v]) => h('option', { value: k }, v.label)));
  const annee = h('input', { type: 'number', id: 'f-annee', value: String(new Date().getFullYear() - 1), min: '2020', max: '2030' });
  const revenu = h('input', { type: 'number', id: 'f-revenu', min: '0', step: '100', placeholder: 'Revenu professionnel N (€)' });

  const form = panel('Nouveau dossier TNS', 'Le dossier regroupe simulation, échéancier URSSAF, comptabilité et révision annuelle.',
    h('div', { class: 'form-grid' },
      h('div', { class: 'field' }, h('label', {}, 'Client'), nom),
      h('div', { class: 'field' }, h('label', {}, 'SIREN'), siren),
      h('div', { class: 'field' }, h('label', {}, 'Régime'), regime),
      h('div', { class: 'field' }, h('label', {}, 'Année de révision'), annee),
      h('div', { class: 'field' }, h('label', {}, 'Revenu N (€)'), revenu)),
    h('div', { class: 'actions' },
      h('button', {
        class: 'btn',
        onclick: () => {
          const d = creerDossier({
            nom: nom.value.trim(),
            siren: siren.value.trim(),
            regime: regime.value,
            anneeRevision: parseInt(annee.value, 10),
            revenu: parseFloat(revenu.value) || 0,
          });
          setActif(d.id);
          onChange();
        },
      }, 'Créer le dossier')));

  const rows = state.dossiers.map((d) => ({
    class: d.id === state.actif ? 'ok' : '',
    client: h('button', {
      class: 'btn ghost small',
      onclick: () => { setActif(d.id); onChange(); },
    }, d.nom),
    siren: d.siren || '—',
    regime: (ACTIVITES[d.activite || d.regime] || ACTIVITES.commerciale).label,
    annee: String(d.anneeRevision),
    actions: h('button', {
      class: 'btn danger small',
      onclick: () => { if (confirm(`Supprimer le dossier « ${d.nom} » ?`)) { supprimerDossier(d.id); onChange(); } },
    }, 'Supprimer'),
  }));

  const liste = panel('Dossiers enregistrés', `${state.dossiers.length} dossier(s) — données stockées localement dans ce navigateur.`,
    state.dossiers.length ? table(
      [{ key: 'client', label: 'Client' }, { key: 'siren', label: 'SIREN' }, { key: 'regime', label: 'Régime' }, { key: 'annee', label: 'Révision', num: true }, { key: 'actions', label: '' }],
      rows) : empty('Aucun dossier pour le moment.'));

  container.append(form, liste);
}

export function renderDossierActif() {
  const d = getDossierActif();
  const el = document.getElementById('dossier-actif');
  if (!el) return;
  el.textContent = d
    ? `Dossier : ${d.nom}${d.siren ? ` — ${d.siren}` : ''} — révision ${d.anneeRevision}`
    : 'Aucun dossier sélectionné';
}
