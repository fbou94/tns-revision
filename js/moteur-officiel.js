import { EXPRESSIONS, construireSituation } from './api-officielle.js';

let enginePromise = null;

async function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const [{ default: Engine }, { default: rules }] = await Promise.all([
        import('https://esm.sh/publicodes@1.8.2'),
        import('https://esm.sh/modele-ti@latest'),
      ]);
      return new Engine(rules);
    })();
    enginePromise.catch(() => { enginePromise = null; });
  }
  return enginePromise;
}

export function parserResultatsMoteur(valeurs) {
  const toutes = EXPRESSIONS.map((e, i) => ({
    code: e.rule,
    nature: e.label,
    info: !!e.info,
    montant: Math.round((valeurs[i] || 0) * 100) / 100,
  }));
  const total = toutes[0]?.montant ?? 0;
  return {
    total,
    lignes: toutes.slice(1).filter((l) => !l.info),
    infos: toutes.slice(1).filter((l) => l.info),
    source: 'moteur-officiel',
  };
}

export async function simulerMoteurOfficiel(inputs) {
  const engine = await getEngine();
  engine.setSituation(construireSituation(inputs));
  const valeurs = EXPRESSIONS.map((e) => {
    const ev = engine.evaluate(e.rule);
    return typeof ev?.nodeValue === 'number' ? ev.nodeValue : 0;
  });
  return parserResultatsMoteur(valeurs);
}

const REGLES_CONVERSION = ['dirigeant . rémunération . totale', 'dirigeant . rémunération . nette'];

export function corrigerTotale(totale1, net1, netCible) {
  return Math.max(0, Math.round((totale1 + (netCible - net1)) * 100) / 100);
}

export async function estimerTotalePourNetMoteur(netCible, inputs) {
  const engine = await getEngine();
  const base = construireSituation({ ...inputs, imposition: 'IS' });
  const totale1 = Math.max(1, Math.round(netCible * 1.45));
  engine.setSituation({ ...base, 'dirigeant . rémunération . totale': `${totale1} €/an` });
  const net1 = engine.evaluate('dirigeant . rémunération . nette').nodeValue || 0;
  if (Math.abs(net1 - netCible) < 1) return { totale: totale1, net: net1, appels: 1 };
  const totale2 = corrigerTotale(totale1, net1, netCible);
  engine.setSituation({ ...base, 'dirigeant . rémunération . totale': `${totale2} €/an` });
  const net2 = engine.evaluate('dirigeant . rémunération . nette').nodeValue || 0;
  return { totale: totale2, net: net2, appels: 2 };
}
