import { Timestamp } from 'firebase/firestore';

export interface ThreadSource {
  id: string;
  updatedAt: string;
  title: string;
  date: string;
  passage: string;
}

export interface MemoryRef {
  id: string;
  updatedAt: string;
  start: number;
  length: number;
}

export interface ChatMessage {
  memoryRefs?: MemoryRef[];
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date | Timestamp;
  threadSources?: ThreadSource[];
  editedAt?: Date | Timestamp;
  originalContent?: string;
}

export interface ConversationState {
  messages: ChatMessage[];
  isTyping: boolean;
  error: string | null;
}

export interface ConversationSummary {
  title: string;
  content: string;
  insights?: string[];
}


