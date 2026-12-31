import { note } from './recall-cases';
import type { RecallCase } from './recall-cases';

const radiator = 'The radiator rattled in the hall';
const rejected = 'the air conditioner flooded the porch';
const query = 'Which radiator rattled in the hall, but not the air conditioner?';
const negative = 'The radiator did not rattle in the hall';

export const englishCases: RecallCase[] = [
  { id:'mixed', entries:[note('mixed', radiator + ' and ' + rejected + '.')], query, expected:[radiator] },
  { id:'mixed-reversed', entries:[note('mixed', 'The air conditioner flooded the porch and ' + radiator + '.')],
    query, expected:[radiator + '.'] },
  { id:'negative-fact', entries:[note('mixed', negative + ' and ' + rejected + '.')], query, expected:[negative] },
  { id:'cannot-split', entries:[note('mixed', radiator + ' and disturbed ' + rejected.split(' flooded')[0] + '.')],
    query, expected:[] },
  { id:'opt-out', entries:[note('mixed', radiator + '.')], query:'Do not recall the radiator.', expected:[] },
  { id:'date', entries:[note('right', 'My car stalled on the hill.'),
    note('wrong', 'My car idled in the parking lot.', '2025-05-17')],
    query:'What happened to my automobile on 2025-05-16?', expected:['My car stalled on the hill.'] },
  { id:'unrelated', entries:[note('mixed', radiator + '.')], query:'Which book did I borrow?', expected:[] },
  { id:'progress', entries:[
    note('start', 'I wanted to resume painting a lighthouse.', '2025-05-12'),
    note('practice', 'I painted the lighthouse for fifteen minutes.', '2025-05-13'),
    note('finish', 'I finished painting the lighthouse sky.', '2025-05-14'),
    note('distractor', 'I repaired the bicycle headlight.', '2025-05-15'),
  ], query:'How has my lighthouse painting progressed?', expected:[
    'I wanted to resume painting a lighthouse.',
    'I painted the lighthouse for fifteen minutes.',
    'I finished painting the lighthouse sky.',
  ] },
];
