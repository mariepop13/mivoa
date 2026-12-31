import type { RecallProfile } from './types';

const subject = /(?:the|a|an|my|your|our|their|his|her|its)\s+/.source;
const verb = /(?:did|does|do|has|have|had|is|are|was|were|[a-z]{2,}ed|went|ran|broke|fell|took|made|left|lost|kept|held|stuck|struck)\b/i.source;
const independentClause = new RegExp('^' + subject + /(?:[\p{L}\p{M}-]+\s+){1,4}/u.source + verb, 'iu');
const coordination = new RegExp(/\s*,?\s+and\s+/.source + '(?=' + subject + ')', 'giu');

export const englishRecall: RecallProfile = {
  concepts: [
    ['car', 'car', /\b(?:car|automobile|vehicle)\b/],
    ['parade-float', 'float', /\bparade float\b/],
    ['armored-vehicle', 'tank', /\b(?:military tank|armored vehicle)\b/],
    ['refrigerator', 'refrigerator', /\b(?:refrigerator|fridge)\b/],
    ['footwear', 'shoes', /\b(?:shoes?|footwear|sneakers?)\b/],
    ['breakfast', 'breakfast', /\b(?:breakfast|morning meal)\b/],
    ['phone', 'phone', /\b(?:mobile phone|cell phone|cellphone|phone|telephone)\b/],
    ['conversation', 'conversation', /\b(?:conversation|chat|chatted)\b/],
    ['appointment', 'appointment', /\b(?:appointment|rendezvous)\b/],
    ['rain', 'rain', /\b(?:rain|rainfall|downpour)\b/],
    ['coat', 'coat', /\b(?:coat|overcoat)\b/],
    ['grocery-store', 'grocery', /\b(?:grocery|supermarket)\b/],
  ],
  optOut: /^(?:skip\b|leave\b.*\bout\b|(?:please\s+)?(?:do not|don't)\s+(?:recall|mention|bring up)\b)/i,
  contrast: /(?:[,;]\s*(?:but\s+|and\s+)?|\b(?:but|and)\s+)(?:especially\s+)?not\s+(?!only\b)|\s+rather than\s+/i,
  independentClause,
  coordination,
  rewriteSearch: text => text,
};
