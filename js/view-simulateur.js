import { h, panel, table, alert, empty } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { calculerCotisations, echeancierPrevisionnel, REGIMES, PASS, fmtEUR, fmtTaux } from './moteur.js';

export function renderSimulateur(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) {
    container.append(panel('Simulateur de cotisations', '', empty('Créez ou sélectionnez un dossier client pour lancer une simulation.')));
    return;
  }

  const annee = h('select', { id: 's-annee' },
    [2025, 2026].map((a) => h('option', { value: String(a), selected: String(a) === String(d.anneeRevision) ? 'selected' : null }, `Année ${a} (PASS ${PASS[a].toLocaleString('fr-FR')} €)`)));
  const revenu = h('input', { type: 'number', id: 's-revenu', min: '0', step: '100', value: String(d.revenu || '') });
  const regime = h('select', { id: 's-regime' },
    Object.entries(REGIMES).map(([k, v]) => h('option', { value: k, selected: k === d.regime ? 'selected' : null }, v.label)));
  const rc = h('input', { type: 'number', id: 's-rc', min: '0', max: '20', step: '0.1', value: d.retraiteComplementaireTaux ?? '' , placeholder: 'auto' });
  const acre = h('input', { type: 'checkbox', id: 's-acre', checked: d.acre ? 'checked' : null });

  const form = panel('Paramètres de la simulation', 'Moteur de calcul basé sur les barèmes officiels URSSAF des travailleurs indépendants (publicodes / mon-entreprise).',
    h('div', { class: 'form-grid' },
      h('div', { class: 'field' }, h('label', {}, 'Année'), annee),
      h('div', { class: 'field' }, h('label', {}, 'Revenu professionnel (€)'), revenu),
      h('div', { class: 'field' }, h('label', {}, 'Régime'), regime),
      h('div', { class: 'field' }, h('label', {}, 'Retraite complémentaire (%)'), rc),
      h('div', { class: 'field' }, h('label', {}, 'ACRE 1ʳᵉ année (-50 % cotisations)'), acre)));

  const resultPanel = h('div', {});
  container.append(form, resultPanel);

  function lancer() {
    const input = {
      revenu: parseFloat(revenu.value) || 0,
      regime: regime.value,
      annee: parseInt(annee.value, 10),
      acre: acre.checked,
      retraiteComplementaireTaux: rc.value === '' ? null : parseFloat(rc.value),
    };
    majDossier(d.id, { revenu: input.revenu, regime: input.regime, acre: input.acre, retraiteComplementaireTaux: input.retraiteComplementaireTaux });
    const res = calculerCotisations(input);

    const rows = res.lignes.map((l) => ({
      nature: `${l.nature}${l.acre ? ' (ACRE -50 %)' : ''}`,
      assiette: fmtEUR(l.assiette),
      taux: fmtTaux(l.taux),
      montant: fmtEUR(l.montant),
    }));
    rows.push({ class: 'total', nature: 'Total des cotisations et contributions', assiette: '', taux: '', montant: fmtEUR(res.total) });

    const ech = echeancierPrevisionnel(res.total, input.annee);
    const echRows = ech.map((e) => ({ label: e.label, montant: fmtEUR(e.montant) }));
    echRows.push({ class: 'total', label: 'Total', montant: fmtEUR(res.total) });

    resultPanel.replaceChildren(
      panel(`Résultat ${input.annee} — ${(REGIMES[input.regime] || REGIMES.commercant).label}`,
        `Revenu ${fmtEUR(res.revenu)} · PASS ${fmtEUR(res.pass)}${res.acre ? ' · ACRE appliqué' : ''}`,
        table([{ key: 'nature', label: 'Nature' }, { key: 'assiette', label: 'Assiette', num: true }, { key: 'taux', label: 'Taux', num: true }, { key: 'montant', label: 'Montant', num: true }], rows)),
      panel(`Échéancier prévisionnel ${input.annee}`, 'Prélèvements trimestriels URSSAF (5 fév. / 5 mai / 5 août / 5 nov.).',
        table([{ key: 'label', label: 'Échéance' }, { key: 'montant', label: 'Montant', num: true }], echRows)));
    onChange();
  }

  form.append(h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Calculer les cotisations')));
  lancer();
}
