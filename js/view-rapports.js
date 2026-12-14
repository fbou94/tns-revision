import { h, panel, table, alert, empty } from './ui.js';
import { getDossierActif } from './store.js';
import { fmtEUR } from './moteur.js';
import { rapprochement, genererEcritures } from './view-compta.js';
import { chargerCacheApi, cleCache } from './view-simulateur.js';

export function renderRapports(container) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) { container.append(panel('Rapports', '', empty('Sélectionnez un dossier client.'))); return; }

  const r = rapprochement(d);
  const sim = chargerCacheApi().get(cleCache(d.id, {
    chiffreAffaires: d.revenu,
    remuneration: d.remuneration || 0,
    activite: d.activite || 'commerciale',
    imposition: d.imposition || 'IR',
    dateCreation: d.dateCreation ? `${d.dateCreation.split('-').reverse().join('/')}` : null,
    acre: !!d.acre,
    charges: d.charges ?? null,
    categorieJuridique: d.categorieJuridique || 'EI',
    siren: d.siren || '',
    conjointCollaborateur: !!d.conjointCollaborateur,
    situationAvancee: d.situationAvancee || '',
  }));
  const ecritures = genererEcritures(d);
  const totalUrssaf = (d.echeancier || []).reduce((s, l) => s + l.montant, 0);
  const totalReg = (d.compta?.reglements || []).reduce((s, e) => s + e.montant, 0);
  const totalProv = (d.compta?.provisions || []).reduce((s, e) => s + e.montant, 0);

  const anomalies = [];
  if (!(d.echeancier || []).length) anomalies.push('Échéancier URSSAF non analysé.');
  if (!sim) {
    anomalies.push('Simulation non disponible : lancez d’abord le calcul dans l’onglet Simulateur (le rapport reprend le résultat en cache du moteur officiel).');
  } else if (Math.abs(totalUrssaf - sim.total) > Math.max(1, sim.total * 0.05)) {
    anomalies.push(`Écart > 5 % entre le total de l’échéancier (${fmtEUR(totalUrssaf)}) et la simulation API (${fmtEUR(sim.total)}).`);
  }
  for (const rat of ['N', 'N-1']) {
    const reste = (r.urssaf[rat] || 0) - (r.reglements[rat] || 0);
    const ecart = Math.round((reste - (r.provisions[rat] || 0)) * 100) / 100;
    if (Math.abs(ecart) > 0.01) anomalies.push(`Écart de provision sur ${rat} : ${fmtEUR(ecart)}.`);
  }

  container.append(
    panel(`Rapport de révision comptable — ${d.nom} (exercice ${d.anneeRevision})`,
      'Document de travail destiné à l’expert-comptable. Impression ou export PDF via le navigateur (Ctrl+P).',
      h('dl', { class: 'kv' },
        h('dt', {}, 'Client'), h('dd', {}, `${d.nom}${d.siren ? ` — SIREN ${d.siren}` : ''}`),
        h('dt', {}, 'Exercice révisé'), h('dd', {}, String(d.anneeRevision)),
        h('dt', {}, 'Nature d’activité'), h('dd', {}, d.activite || d.regime || 'commerciale'),
        h('dt', {}, 'Revenu N'), h('dd', {}, fmtEUR(d.revenu)),
        h('dt', {}, 'Cotisations simulées N (moteur officiel)'), h('dd', {}, sim ? fmtEUR(sim.total) : 'non calculée'),
        h('dt', {}, 'Total échéancier URSSAF'), h('dd', {}, fmtEUR(totalUrssaf)),
        h('dt', {}, 'Provisions 486'), h('dd', {}, fmtEUR(totalProv)),
        h('dt', {}, 'Règlements URSSAF'), h('dd', {}, fmtEUR(totalReg)),
        h('dt', {}, 'Écritures proposées'), h('dd', {}, `${ecritures.length} ligne(s)`)),
      h('h3', {}, 'Points d’attention'),
      anomalies.length
        ? h('ul', {}, anomalies.map((a) => h('li', {}, a)))
        : h('p', { class: 'muted' }, 'Aucun point d’attention détecté.'),
      h('div', { class: 'actions no-print' }, h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimer / exporter en PDF'))),
    panel(`Synthèse client — ${d.nom}`, 'Version simplifiée destinée au client.',
      table(
        [{ key: 'poste', label: 'Poste' }, { key: 'montant', label: 'Montant', num: true }],
        [
          { poste: `Cotisations sociales estimées ${d.anneeRevision} (moteur officiel URSSAF)`, montant: sim ? fmtEUR(sim.total) : '—' },
          { poste: 'Cotisations déjà réglées à l’URSSAF', montant: fmtEUR(totalReg) },
          { poste: `Reste à régulariser`, montant: fmtEUR(totalUrssaf - totalReg), class: 'total' },
        ]),
      h('p', { class: 'hint' }, 'Document indicatif : les montants définitifs figurent sur l’échéancier URSSAF.'),
      h('div', { class: 'actions no-print' }, h('button', { class: 'btn ghost', onclick: () => window.print() }, 'Imprimer la synthèse'))));
}
