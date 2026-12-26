type Language = 'fr' | 'en';

const prompts = [
  {
    match: /\b(?:fatigu\w*|epuis\w*|sommeil|dormir|repos|sleep\w*|tired|exhausted|rest)\b/,
    fr: 'Quel petit moment de repos pourrais-tu te réserver ?',
    en: 'When could you make a little room for rest?',
  },
  {
    match: /\b(?:stress\w*|inquiet\w*|peur|anxi\w*|overwhelm\w*|worr\w+|afraid)\b/,
    fr: 'Quelle part de cette situation est entre tes mains ?',
    en: 'What part of this situation is within your control?',
  },
  {
    match: /\b(?:peindre|peins|peint\w*|aquarelle|dessin\w*|creer|paint\w*|watercolou?r|draw\w*)\b/,
    fr: 'Quel détail aimerais-tu explorer la prochaine fois que tu créeras ?',
    en: 'What detail would you like to explore next time you create?',
  },
  {
    match: /\b(?:joie|heureu\w+|fier\w*|merci|reconnaissan\w*|glad|happy|proud|grateful|joy)\b/,
    fr: 'Quel détail de ce moment voudrais-tu garder en mémoire ?',
    en: 'Which detail of this moment would you like to remember?',
  },
  {
    match: /\b(?:ami\w*|famille|couple|dispute|relation\w*|friend\w*|family|argument|partner)\b/,
    fr: 'Qu’aimerais-tu que l’autre personne comprenne ?',
    en: 'What would you like the other person to understand?',
  },
];

const fallback = {
  fr: 'Qu’est-ce qui compte le plus pour toi dans ce que tu viens d’écrire ?',
  en: 'What matters most to you in what you just wrote?',
};

const feeling = /\b(?:je (?:me sens|me sentais|suis|suis restee?)|j etais|i (?:feel|felt|am|m|was)) (?:\w+ ){0,2}(?:heureu\w+|fier\w*|frustre\w*|triste|calme|anxi\w*|inquiet\w*|stresse\w*|soulage\w*|fatigue\w*|epuise\w*|decourage\w*|motive\w*|en colere|joyeu\w*|happy|proud|sad|angry|calm|relieved|excited|worried|afraid|tired|stressed|motivated|discouraged|grateful|frustrated|overwhelmed)\b|\bj ai peur\b/;
const insight = /\b(?:j ai (?:compris|appris|realise|decouvert|remarque)|je (?:realise|remarque|comprends|me rends compte)|i (?:learned|learnt|realized|realised|noticed|discovered|realize|realise|understand))\b/;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, ' ');
}

export function journalReflection(content: string, lang: Language): {
  question: string; excerpt: string; emotions?: string; discovery?: string; next: string;
} {
  const lines = (content.match(/[^.!?\n]+[.!?]*/gu) ?? [])
    .map(text => text.trim()).filter(text => text && !text.endsWith('?'));
  const latest = lines.at(-1) ?? content.trim();
  const topic = normalize(latest);
  const question = (prompts.find(prompt => prompt.match.test(topic)) ?? fallback)[lang];
  // Quote the person's actual words, including negation, rather than assigning a mood.
  const reversed = lines.reverse();
  const emotions = reversed.find(text => feeling.test(normalize(text)));
  const discovery = reversed.find(text => insight.test(normalize(text)));
  const excerpt = reversed.find(text => text !== discovery && text !== emotions) ?? latest;
  const next = {
    fr: 'Quel petit geste pourrait donner suite à cette réflexion ?',
    en: 'What small step could follow from this reflection?',
  };
  return { question, excerpt, emotions, discovery, next: next[lang] };
}

export function appendReflection(content: string, question: string, answer: string): string {
  if (!content.trim() || !answer.trim()) return content;
  return `${content}\n\n${question}\n${answer.trim()}`;
}
