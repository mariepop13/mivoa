import { englishCases } from '../../src/lib/__tests__/fixtures/recall-en';
import { frenchCases } from '../../src/lib/__tests__/fixtures/recall-fr';

export const languages = [
  {
    lang:'en', cases:englishCases, send:'send', memory:'Memory on', done:'Done',
    toggle:'Improved recall (experimental)', regenerate:'Regenerate from here', confirm:'New',
  },
  {
    lang:'fr', cases:frenchCases, send:'Envoyer', memory:'Mémoire active', done:'Terminer',
    toggle:'Rappel amélioré (expérimental)', regenerate:"Régénérer à partir d'ici", confirm:'Nouvelle',
  },
] as const;
