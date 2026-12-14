import { h, panel, table, empty } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { renderDossierActif } from './view-dossiers.js';
import { calculerCotisations, echeancierPrevisionnel, REGIMES, fmtEUR } from './moteur.js';

export function renderPrevision(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) { container.append(panel('Prévision N+1', '', empty('Sélectionnez un dossier client.'))); return; }

  const anneeN1 = d.anneeRevision + 1;
  const revenu = h('input', { type: 'number', id: 'p-revenu', min: '0', step: '100', value: String(d.prevision?.revenu ?? d.revenu ?? '') });
  const regime = h('select', { id: 'p-regime' },
    Object.entries(REGIMES).map(([k, v]) => h('option', { value: k, selected: k === d.regime ? 'selected' : null }, v.label)));

  const resultats = h('div', {});
  container.append(
    panel(`Prévision de trésorerie ${anneeN1}`, `Estimation des cotisations et des échéances de prélèvement URSSAF pour l’année ${anneeN1}.`,
      h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', {}, `Revenu prévisionnel ${anneeN1} (€)`), revenu),
        h('div', { class: 'field' }, h('label', {}, 'Régime'), regime)),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Calculer la prévision'))),
    resultats);

  function lancer() {
    const input = {
      revenu: parseFloat(revenu.value) || 0,
      regime: regime.value,
      annee: anneeN1,
      acre: false,
      retraiteComplementaireTaux: d.retraiteComplementaireTaux,
    };
    majDossier(d.id, { prevision: { revenu: input.revenu } });
    const res = calculerCotisations(input);
    const ech = echeancierPrevisionnel(res.total, anneeN1);
    let cumul = 0;
    const rows = ech.map((e) => {
      cumul += e.montant;
      return { label: e.label, montant: fmtEUR(e.montant), cumul: fmtEUR(Math.round(cumul * 100) / 100) };
    });
    rows.push({ class: 'total', label: `Total ${anneeN1}`, montant: fmtEUR(res.total), cumul: '' });

    resultats.replaceChildren(
      panel(`Cotisations prévisionnelles ${anneeN1}`, `Revenu prévisionnel ${fmtEUR(res.revenu)} — total annuel estimé.`,
        table([{ key: 'label', label: 'Échéance de prélèvement' }, { key: 'montant', label: 'Cotisations du trimestre', num: true }, { key: 'cumul', label: 'Cumulé', num: true }], rows)));
    renderDossierActif();
  }
  lancer();
}
