import { renderDossiers, renderDossierActif } from './view-dossiers.js';
import { renderSimulateur } from './view-simulateur.js';
import { renderEcheancier } from './view-echeancier.js';
import { renderCompta, renderRevision } from './view-compta.js';
import { renderPrevision } from './view-prevision.js';
import { renderRapports } from './view-rapports.js';
import { exportDossier, importDossier, getDossierActif } from './store.js';
import { toast } from './ui.js';

const VIEWS = {
  dossiers: renderDossiers,
  simulateur: renderSimulateur,
  echeancier: renderEcheancier,
  compta: renderCompta,
  revision: renderRevision,
  prevision: renderPrevision,
  rapports: (el) => renderRapports(el),
};

function renderAll(viewName) {
  renderDossierActif();
  for (const [name, el] of Object.entries(VIEWS)) {
    const section = document.getElementById(`view-${name}`);
    if (!section) continue;
    section.classList.toggle('active', name === viewName);
    if (name === viewName) VIEWS[name](section, () => renderAll(viewName));
  }
}

document.getElementById('nav').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (!btn) return;
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
  renderAll(btn.dataset.view);
});

document.getElementById('btn-export').addEventListener('click', () => {
  const d = getDossierActif();
  if (!d) return toast('Sélectionnez un dossier client', 'error');
  const blob = new Blob([exportDossier(d.id)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dossier-${d.nom.replace(/\W+/g, '-')}.json`;
  document.body.append(a); a.click(); a.remove();
});

document.getElementById('btn-import').addEventListener('click', () => document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    importDossier(await f.text());
    renderAll('dossiers');
  } catch (err) {
    toast(`Import impossible : ${err.message}`, 'error');
  }
});

renderAll('dossiers');
