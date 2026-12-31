import { note } from './recall-cases';
import type { RecallCase } from './recall-cases';

const radiator = 'Le radiateur a vibré dans le salon';
const rejected = 'le climatiseur a inondé la véranda';
export const frenchContrast = 'Quel radiateur a vibré dans le salon, et surtout pas le climatiseur?';
const query = frenchContrast.normalize('NFD');
const negative = 'Le radiateur n’a pas vibré dans le salon';

export const frenchCases: RecallCase[] = [
  { id:'mixed', entries:[note('mixed', radiator + ' et ' + rejected + '.')], query, expected:[radiator] },
  { id:'mixed-reversed', entries:[note('mixed', 'Le climatiseur a inondé la véranda et ' + radiator + '.')],
    query, expected:[radiator + '.'] },
  { id:'negative-fact', entries:[note('mixed', negative + ' et ' + rejected + '.')], query, expected:[negative] },
  { id:'cannot-split', entries:[note('mixed', radiator + ' et a dérangé le climatiseur.')], query, expected:[] },
  { id:'opt-out', entries:[note('mixed', radiator + '.')], query:'Laisse faire le radiateur.', expected:[] },
  { id:'date', entries:[note('right', 'Ma voiture grince en montant la côte.'),
    note('wrong', 'Ma voiture roule très bien en ville.', '2025-05-17')],
    query:'Que dit mon char le 2025-05-16?', expected:['Ma voiture grince en montant la côte.'] },
  { id:'unrelated', entries:[note('mixed', radiator + '.')], query:'Quel livre ai-je emprunté?', expected:[] },
  { id:'progress', entries:[
    note('start', 'Je voulais reprendre la peinture du phare.', '2025-05-12'),
    note('practice', 'J’ai peint le phare pendant quinze minutes.', '2025-05-13'),
    note('finish', 'J’ai fini de peindre le ciel du phare.', '2025-05-14'),
    note('distractor', 'J’ai réparé la lumière du vélo.', '2025-05-15'),
  ], query:'Comment ma peinture du phare a-t-elle progressé?', expected:[
    'Je voulais reprendre la peinture du phare.',
    'J’ai peint le phare pendant quinze minutes.',
    'J’ai fini de peindre le ciel du phare.',
  ] },
];
