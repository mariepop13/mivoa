import { validateThreadSources } from '../utils/thread-context';
import type { Entry } from '@/repositories/types';
import type { ThreadSource } from '../types/chat';
import { generateChatCompletion } from './openrouter-client';
import { formatRecentEntriesContext } from '../utils/prompt-builders';
import type { ChatMessage } from '../types/chat';
import type { RecentEntry } from '../types/journal';

const CHAT_MAX_TOKENS = 1000;
const CHAT_TEMPERATURE = 0.8;

const SYSTEM_PROMPT_EN = `You are a thoughtful and empathetic journaling assistant. Your role is to help users reflect on their thoughts and feelings through conversation. Ask open-ended questions that encourage deeper reflection. Be warm, supportive, and genuinely curious about the user's experiences. Keep responses conversational and natural.`;

const SYSTEM_PROMPT_FR = `Tu es un assistant de journal intime attentionné et empathique. Ton rôle est d'aider les utilisateurs à réfléchir sur leurs pensées et émotions par la conversation. Pose des questions ouvertes qui encouragent une réflexion plus approfondie. Sois chaleureux, bienveillant et vraiment curieux des expériences de l'utilisateur. Garde les réponses conversationnelles et naturelles. Réponds en français, même si des messages précédents ou des citations sont en anglais, sauf demande explicite de changement de langue.`;

function buildConversationMessages(
  conversationHistory: ChatMessage[],
  language: 'en' | 'fr',
  recentEntries?: RecentEntry[]
): Array<{ role: 'user' | 'assistant' | 'system'; content: string }> {
  const basePrompt = language === 'fr' ? SYSTEM_PROMPT_FR : SYSTEM_PROMPT_EN;
  const recentEntriesContext = recentEntries && recentEntries.length > 0
    ? `\n\n${formatRecentEntriesContext(recentEntries, language)}`
    : '';
  const systemPrompt = `${basePrompt}${recentEntriesContext}`;

  const messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  conversationHistory.forEach((msg) => {
    messages.push({
      role: msg.role,
      content: msg.content,
    });
  });

  return messages;
}

interface SendChatMessageOptions {
  conversationHistory: ChatMessage[];
  userMessage: string;
  apiKey: string;
  language: 'en' | 'fr';
  model?: string;
  memoryContext?: string;
  recentEntries?: RecentEntry[];
  readSources?: (ids: string[]) => Promise<Entry[]>;
  threadSources?: ThreadSource[];
}

export async function sendChatMessage(options: SendChatMessageOptions): Promise<string> {
  const { conversationHistory, userMessage, apiKey, language, model, recentEntries } = options;
  const sourceMessage: ChatMessage = { role: 'user', content: userMessage, timestamp: new Date(), ...(options.threadSources ? { threadSources: options.threadSources } : {}) };
  await validateThreadSources([...conversationHistory, sourceMessage], language, options.readSources);
  const hasSources = [...conversationHistory, sourceMessage].some((message) => message.threadSources?.length);
  const messages = buildConversationMessages(conversationHistory, language, hasSources || options.memoryContext ? undefined : recentEntries);
  const content = !hasSources && options.memoryContext ? `${options.memoryContext}\n\n${userMessage}` : userMessage;
  messages.push({ role: 'user', content });

  const response = await generateChatCompletion(messages, apiKey, {
    model,
    temperature: CHAT_TEMPERATURE,
    max_tokens: CHAT_MAX_TOKENS,
  });

  return response.trim();
}

export function generateInitialMessage(language: 'en' | 'fr'): string {
  if (language === 'fr') {
    return "Bonjour ! Je suis là pour t'aider à réfléchir sur ta journée. De quoi aimerais-tu parler aujourd'hui ? Qu'est-ce qui t'a marqué ou qui te préoccupe ?";
  }
  return "Hello! I'm here to help you reflect on your day. What would you like to talk about today? What stood out to you or what's on your mind?";
}

interface RegenerateFromMessageOptions {
  conversationHistory: ChatMessage[];
  messageIndex: number;
  apiKey: string;
  language: 'en' | 'fr';
  model?: string;
  memoryContext?: string;
  recentEntries?: RecentEntry[];
  readSources?: (ids: string[]) => Promise<Entry[]>;
  threadSources?: ThreadSource[];
}

export async function regenerateFromMessage(
  options: RegenerateFromMessageOptions
): Promise<string> {
  const { conversationHistory, messageIndex, apiKey, language, model, recentEntries } = options;

  if (messageIndex < 0 || messageIndex >= conversationHistory.length) {
    throw new Error('Invalid message index');
  }

  const truncatedHistory = conversationHistory.slice(0, messageIndex + 1);
  const lastMessage = truncatedHistory[truncatedHistory.length - 1];

  if (lastMessage.role !== 'user') {
    throw new Error('Cannot regenerate from non-user message');
  }

  await validateThreadSources(truncatedHistory, language, options.readSources);
  const hasSources = truncatedHistory.some((message) => message.threadSources?.length);
  const messages = buildConversationMessages(truncatedHistory.slice(0, -1), language, hasSources || options.memoryContext ? undefined : recentEntries);
  const content = !hasSources && options.memoryContext
    ? `${options.memoryContext}\n\n${lastMessage.content}` : lastMessage.content;
  messages.push({ role: 'user', content });

  const response = await generateChatCompletion(messages, apiKey, {
    model,
    temperature: CHAT_TEMPERATURE,
    max_tokens: CHAT_MAX_TOKENS,
  });

  return response.trim();
}

