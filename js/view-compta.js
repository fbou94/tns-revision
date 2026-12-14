import { h, panel, table, alert, empty } from './ui.js';
import { getDossierActif, majDossier } from './store.js';
import { fmtEUR } from './moteur.js';

export function renderCompta(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) { container.append(panel('Comptabilité Tiime', '', empty('Sélectionnez un dossier client.'))); return; }

  d.compta = d.compta || { provisions: [], reglements: [] };

  const type = h('select', { id: 'c-type' }, h('option', { value: 'provision' }, 'Provision (compte 486)'), h('option', { value: 'reglement' }, 'Règlement (compte 437/512)'));
  const date = h('input', { type: 'date', id: 'c-date' });
  const libelle = h('input', { type: 'text', id: 'c-libelle', placeholder: 'Libellé (ex. provision cotisations N)' });
  const nature = h('input', { type: 'text', id: 'c-nature', placeholder: 'Nature (ex. retraite, maladie…)' });
  const rattachement = h('select', { id: 'c-rat' }, h('option', { value: 'N' }, `N (${d.anneeRevision})`), h('option', { value: 'N-1' }, `N-1 (${d.anneeRevision - 1})`));
  const montant = h('input', { type: 'number', id: 'c-montant', min: '0', step: '0.01', placeholder: '0,00' });

  function ligneEntry(e, i) {
    return {
      key: `${e.type}-${i}`,
      type: e.type === 'provision' ? 'Provision 486' : 'Règlement 437/512',
      date: e.date,
      libelle: e.libelle,
      nature: e.nature || '—',
      rattachement: h('span', { class: `badge ${e.rattachement === 'N-1' ? 'n1' : 'n'}` }, e.rattachement),
      montant: fmtEUR(e.montant),
      del: h('button', { class: 'btn danger small', onclick: () => {
        const arr = e.type === 'provision' ? d.compta.provisions : d.compta.reglements;
        arr.splice(i, 1);
        majDossier(d.id, { compta: d.compta });
        onChange();
      } }, '×'),
    };
  }

  function afficher() {
    const rows = [
      ...d.compta.provisions.map((e, i) => ligneEntry({ ...e, type: 'provision' }, i)),
      ...d.compta.reglements.map((e, i) => ligneEntry({ ...e, type: 'reglement' }, i)),
    ];
    const totalProv = d.compta.provisions.reduce((s, e) => s + e.montant, 0);
    const totalReg = d.compta.reglements.reduce((s, e) => s + e.montant, 0);
    if (rows.length) {
      rows.push({ class: 'total', key: 't1', type: '', date: '', libelle: 'Total provisions', nature: '', rattachement: '', montant: fmtEUR(totalProv), del: '' });
      rows.push({ class: 'total', key: 't2', type: '', date: '', libelle: 'Total règlements', nature: '', rattachement: '', montant: fmtEUR(totalReg), del: '' });
    }
    liste.replaceChildren(panel('Données saisies (export Tiime manuel)',
      'En v1, les écritures Tiime sont saisies à la main à partir de l’export du logiciel comptable.',
      rows.length ? table(
        [{ key: 'type', label: 'Type' }, { key: 'date', label: 'Date' }, { key: 'libelle', label: 'Libellé' }, { key: 'nature', label: 'Nature' }, { key: 'rattachement', label: 'Rattachement' }, { key: 'montant', label: 'Montant', num: true }, { key: 'del', label: '' }],
        rows) : empty('Aucune écriture saisie.')));
  }

  const liste = h('div', {});
  container.append(
    panel('Saisie comptabilité Tiime', `Dossier ${d.nom}. Ajoutez les provisions constatées et les règlements effectués à l’URSSAF.`,
      h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', {}, 'Type'), type),
        h('div', { class: 'field' }, h('label', {}, 'Date'), date),
        h('div', { class: 'field' }, h('label', {}, 'Libellé'), libelle),
        h('div', { class: 'field' }, h('label', {}, 'Nature'), nature),
        h('div', { class: 'field' }, h('label', {}, 'Rattachement'), rattachement),
        h('div', { class: 'field' }, h('label', {}, 'Montant (€)'), montant)),
      h('div', { class: 'actions' }, h('button', {
        class: 'btn',
        onclick: () => {
          const m = parseFloat(montant.value) || 0;
          if (!libelle.value.trim() || m <= 0) { alert('Libellé et montant requis.'); return; }
          const entry = { date: date.value, libelle: libelle.value.trim(), nature: nature.value.trim(), rattachement: rattachement.value, montant: m };
          (type.value === 'provision' ? d.compta.provisions : d.compta.reglements).push(entry);
          majDossier(d.id, { compta: d.compta });
          libelle.value = ''; nature.value = ''; montant.value = '';
          afficher(); onChange();
        },
      }, 'Ajouter'))),
    liste);
  afficher();
}

export function rapprochement(d) {
  const ech = d.echeancier || [];
  const compta = d.compta || { provisions: [], reglements: [] };
  const parRattachement = { N: 0, 'N-1': 0 };
  for (const l of ech) parRattachement[l.rattachement] = (parRattachement[l.rattachement] || 0) + l.montant;
  const prov = { N: 0, 'N-1': 0 };
  for (const p of compta.provisions) prov[p.rattachement] = (prov[p.rattachement] || 0) + p.montant;
  const reg = { N: 0, 'N-1': 0 };
  for (const r of compta.reglements) reg[r.rattachement] = (reg[r.rattachement] || 0) + r.montant;
  return { urssaf: parRattachement, provisions: prov, reglements: reg };
}

export function genererEcritures(d) {
  const r = rapprochement(d);
  const annee = d.anneeRevision;
  const dateCloture = `${annee}-12-31`;
  const ecritures = [];
  let n = 1;
  const add = (date, compte, libelle, debit, credit) => {
    ecritures.push({ numero: n++, date, journal: 'OD', compte, libelle, debit: Math.round(debit * 100) / 100, credit: Math.round(credit * 100) / 100 });
  };

  for (const rat of ['N', 'N-1']) {
    const du = r.urssaf[rat] || 0;
    const provisionne = r.provisions[rat] || 0;
    const regle = r.reglements[rat] || 0;
    const reste = du - regle;
    if (Math.abs(reste - provisionne) > 0.01) {
      const ecart = reste - provisionne;
      if (ecart > 0) {
        add(dateCloture, '646', `Régularisation cotisations TNS ${rat} — complément de charge`, ecart, 0);
        add(dateCloture, '486', `Régularisation cotisations TNS ${rat} — complément de provision`, 0, ecart);
      } else {
        add(dateCloture, '486', `Régularisation cotisations TNS ${rat} — reprise de provision excédentaire`, -ecart, 0);
        add(dateCloture, '646', `Régularisation cotisations TNS ${rat} — reprise de charge`, 0, -ecart);
      }
    }
    if (reste > 0.01) {
      add(dateCloture, '437', `Cotisations TNS ${rat} restant dues à la clôture`, reste, 0);
      add(dateCloture, '486', `Cotisations TNS ${rat} restant dues à la clôture`, 0, reste);
    }
  }
  for (const p of (d.compta?.provisions || [])) {
    add(p.date || dateCloture, '486', `Reprise provision ${p.libelle}`, p.montant, 0);
    add(p.date || dateCloture, '646', `Reprise provision ${p.libelle}`, 0, p.montant);
  }
  for (const g of (d.compta?.reglements || [])) {
    add(g.date || dateCloture, '437', `Règlement URSSAF — ${g.libelle}`, g.montant, 0);
    add(g.date || dateCloture, '512', `Règlement URSSAF — ${g.libelle}`, 0, g.montant);
  }
  return ecritures;
}

export function ecrituresToCsv(ecritures) {
  const head = 'numero;date;journal;compte;libelle;debit;credit';
  const lines = ecritures.map((e) => [e.numero, e.date, e.journal, e.compte, `"${e.libelle.replace(/"/g, '""')}"`, e.debit.toFixed(2).replace('.', ','), e.credit.toFixed(2).replace('.', ',')].join(';'));
  return [head, ...lines].join('\n');
}

export function renderRevision(container, onChange) {
  container.replaceChildren();
  const d = getDossierActif();
  if (!d) { container.append(panel('Révision & écritures', '', empty('Sélectionnez un dossier client.'))); return; }

  const r = rapprochement(d);
  const rows = ['N', 'N-1'].map((rat) => {
    const du = r.urssaf[rat] || 0;
    const prov = r.provisions[rat] || 0;
    const reg = r.reglements[rat] || 0;
    const reste = du - reg;
    const ecart = Math.round((reste - prov) * 100) / 100;
    return {
      class: Math.abs(ecart) > 0.01 ? 'warn' : 'ok',
      rat: h('span', { class: `badge ${rat === 'N-1' ? 'n1' : 'n'}` }, rat === 'N-1' ? `N-1 (${d.anneeRevision - 1})` : `N (${d.anneeRevision})`),
      urssaf: fmtEUR(du),
      prov: fmtEUR(prov),
      reg: fmtEUR(reg),
      reste: fmtEUR(reste),
      ecart: fmtEUR(ecart),
    };
  });

  const echVide = (d.echeancier || []).length === 0;
  const comptaVide = !(d.compta?.provisions?.length || d.compta?.reglements?.length);

  const ecritures = genererEcritures(d);
  const ecRows = ecritures.map((e) => ({
    numero: String(e.numero),
    date: e.date,
    compte: e.compte,
    libelle: e.libelle,
    debit: e.debit ? fmtEUR(e.debit) : '',
    credit: e.credit ? fmtEUR(e.credit) : '',
  }));

  container.append(
    panel('Rapprochement URSSAF ↔ comptabilité', 'Cotisations dues selon l’échéancier, provisions constatées et règlements effectués, par année de rattachement.',
      echVide ? alert('Aucun échéancier URSSAF analysé pour ce dossier (voir l’onglet Échéancier URSSAF).', 'error') : null,
      comptaVide ? alert('Aucune donnée comptable saisie (voir l’onglet Comptabilité Tiime).', 'error') : null,
      table(
        [{ key: 'rat', label: 'Rattachement' }, { key: 'urssaf', label: 'Cotisations URSSAF dues', num: true }, { key: 'prov', label: 'Provisions 486', num: true }, { key: 'reg', label: 'Règlements', num: true }, { key: 'reste', label: 'Reste dû', num: true }, { key: 'ecart', label: 'Écart provision', num: true }],
        rows)),
    panel(`Écritures de régularisation proposées — clôture ${d.anneeRevision}`,
      `${ecritures.length} ligne(s) générées (journal OD, comptes 646 / 486 / 437 / 512). À valider avant intégration dans Tiime.`,
      ecRows.length ? table(
        [{ key: 'numero', label: 'N°', num: true }, { key: 'date', label: 'Date' }, { key: 'compte', label: 'Compte' }, { key: 'libelle', label: 'Libellé' }, { key: 'debit', label: 'Débit', num: true }, { key: 'credit', label: 'Crédit', num: true }],
        ecRows) : empty('Aucune écriture à générer.'),
      h('div', { class: 'actions' }, h('button', {
        class: 'btn',
        onclick: () => {
          const blob = new Blob([ecrituresToCsv(ecritures)], { type: 'text/csv;charset=utf-8' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `ecritures-${d.nom.replace(/\W+/g, '-')}-${d.anneeRevision}.csv` });
          document.body.append(a); a.click(); a.remove();
        },
      }, 'Télécharger les écritures (CSV)'))));
}
