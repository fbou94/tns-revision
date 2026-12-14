export const ECHEANCES_TRIMESTRIELLES = [
  { mois: 2, jour: 5, label: '5 février' },
  { mois: 5, jour: 5, label: '5 mai' },
  { mois: 8, jour: 5, label: '5 août' },
  { mois: 11, jour: 5, label: '5 novembre' },
];

export function echeancierPrevisionnel(total, annee) {
  const part = Math.round((total / 4) * 100) / 100;
  return ECHEANCES_TRIMESTRIELLES.map((e, i) => ({
    annee,
    date: `${annee}-${String(e.mois).padStart(2, '0')}-${String(e.jour).padStart(2, '0')}`,
    label: `${e.label} ${annee}`,
    montant: i === 3 ? Math.round((total - part * 3) * 100) / 100 : part,
  }));
}

export function fmtEUR(v) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(v || 0);
}

export function fmtTaux(t) {
  return `${(t * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;
}
