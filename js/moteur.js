export const PASS = {
  2025: 47100,
  2026: 48060,
};

export const REGIMES = {
  commercant: {
    label: 'Commerçant / Artisan',
    retraiteComplementaireDefaut: { t1: 0.07, t2: 0.08 },
    formation: 0.0025,
    maladie: 0.065,
  },
  liberal: {
    label: 'Profession libérale non réglementée',
    retraiteComplementaireDefaut: { t1: 0.08, t2: 0.09 },
    formation: 0.0025,
    maladie: 0.065,
  },
};

export const NATURES = {
  maladie: 'Maladie-maternité',
  retraite_base_t1: 'Retraite de base (tranche 1)',
  retraite_base_t2: 'Retraite de base (tranche 2)',
  retraite_complementaire_t1: 'Retraite complémentaire (tranche 1)',
  retraite_complementaire_t2: 'Retraite complémentaire (tranche 2)',
  invalidite_deces: 'Invalidité-décès',
  csg_crds: 'CSG/CRDS',
  formation: 'Formation professionnelle',
};

export function tauxRetraiteComplementaire(dossier) {
  const r = REGIMES[dossier.regime] || REGIMES.commercant;
  if (dossier.retraiteComplementaireTaux != null) {
    return { t1: dossier.retraiteComplementaireTaux / 100, t2: dossier.retraiteComplementaireTaux / 100 };
  }
  return r.retraiteComplementaireDefaut;
}

export function calculerCotisations({ revenu, regime = 'commercant', annee = 2025, acre = false, retraiteComplementaireTaux = null }) {
  const pass = PASS[annee] || PASS[2025];
  const r = REGIMES[regime] || REGIMES.commercant;
  const rc = retraiteComplementaireTaux != null
    ? { t1: retraiteComplementaireTaux / 100, t2: retraiteComplementaireTaux / 100 }
    : r.retraiteComplementaireDefaut;

  const t1 = Math.min(Math.max(revenu, 0), pass);
  const t2 = Math.min(Math.max(revenu - pass, 0), 4 * pass);

  const lignes = [];
  const push = (code, assiette, taux, options = {}) => {
    let montant = assiette * taux;
    if (options.acre) montant = montant / 2;
    lignes.push({
      code,
      nature: NATURES[code] || code,
      assiette: Math.round(assiette * 100) / 100,
      taux,
      acre: !!options.acre,
      montant: Math.round(montant * 100) / 100,
    });
  };

  push('maladie', revenu, r.maladie, { acre });
  push('retraite_base_t1', t1, 0.1775, { acre });
  if (t2 > 0) push('retraite_base_t2', t2, 0.006, { acre });
  push('retraite_complementaire_t1', t1, rc.t1, { acre });
  if (t2 > 0) push('retraite_complementaire_t2', t2, rc.t2, { acre });
  push('invalidite_deces', t1, 0.013, { acre });
  push('csg_crds', revenu, 0.097, {});
  push('formation', revenu, r.formation, {});

  const total = Math.round(lignes.reduce((s, l) => s + l.montant, 0) * 100) / 100;
  return { annee, pass, revenu, regime, acre, lignes, total };
}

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
