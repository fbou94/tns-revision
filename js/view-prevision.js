import { h, panel, table, alert, empty, toast } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { renderDossierActif } from './view-dossiers.js';
import { echeancierPrevisionnel, fmtEUR } from './moteur.js';
import { simulerMoteurOfficiel } from './moteur-officiel.js';
import { chargerCacheApi, cleCache } from './view-simulateur.js';

export function renderPrevision(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) { container.append(panel('Prévision N+1', '', empty('Sélectionnez un dossier client.'))); return; }

  const anneeN1 = d.anneeRevision + 1;
  const revenu = h('input', { type: 'number', id: 'p-revenu', min: '0', step: '100', value: String(d.prevision?.revenu ?? d.revenu ?? '') });

  const resultats = h('div', {});
  container.append(
    panel(`Prévision de trésorerie ${anneeN1}`, `Estimation des cotisations ${anneeN1} par le moteur officiel URSSAF embarqué (aucun appel réseau).`,
      h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', {}, `Chiffre d'affaires prévisionnel ${anneeN1} (€)`), revenu)),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, `Calculer (moteur officiel)`))),
    resultats);

  async function lancer() {
    const inputs = {
      chiffreAffaires: parseFloat(revenu.value) || 0,
      remuneration: parseFloat(revenu.value) || 0,
      activite: d.activite || 'commerciale',
      imposition: d.imposition || 'IR',
      dateCreation: d.dateCreation ? `${d.dateCreation.split('-').reverse().join('/')}` : null,
      acre: false,
      charges: d.charges ?? null,
      categorieJuridique: d.categorieJuridique || 'EI',
      siren: d.siren || '',
      conjointCollaborateur: !!d.conjointCollaborateur,
      situationAvancee: d.situationAvancee || '',
    };
    majDossier(d.id, { prevision: { revenu: inputs.chiffreAffaires } });
    resultats.replaceChildren(alert('Calcul par le moteur officiel URSSAF en cours…', 'info'));

    const cle = cleCache(d.id + '-prevision', inputs);
    const cache = chargerCacheApi();
    let res = cache.get(cle);
    if (res) {
      toast('Résultat repris du cache (aucun appel API)', '');
    } else {
      try {
        res = await simulerMoteurOfficiel(inputs);
        cache.set(cle, res);
        localStorage.setItem('ie-api-cache-v1', JSON.stringify([...cache].slice(-50)));
      } catch (err) {
        resultats.replaceChildren(panel('Échec du chargement du moteur officiel URSSAF',
          'Vérifiez votre connexion (chargement du moteur via CDN), puis réessayez.',
          alert(`Erreur : ${err.message}`, 'error'),
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: lancer }, 'Réessayer'))));
        toast(`Moteur officiel indisponible : ${err.message}`, 'error');
        renderDossierActif();
        return;
      }
    }

    const ech = echeancierPrevisionnel(res.total, anneeN1);
    let cumul = 0;
    const rows = ech.map((e) => {
      cumul += e.montant;
      return { label: e.label, montant: fmtEUR(e.montant), cumul: fmtEUR(Math.round(cumul * 100) / 100) };
    });
    rows.push({ class: 'total', label: `Total ${anneeN1}`, montant: fmtEUR(res.total), cumul: '' });

    resultats.replaceChildren(
      panel(`Cotisations prévisionnelles ${anneeN1} — moteur officiel URSSAF`, `Chiffre d'affaires prévisionnel ${fmtEUR(inputs.chiffreAffaires)} — total annuel estimé par le moteur officiel URSSAF.`,
        table([{ key: 'label', label: 'Échéance de prélèvement' }, { key: 'montant', label: 'Cotisations du trimestre', num: true }, { key: 'cumul', label: 'Cumulé', num: true }], rows)));
    renderDossierActif();
  }
}
