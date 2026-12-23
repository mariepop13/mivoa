import { Timestamp } from 'firebase/firestore';

export interface ThreadSource {
  id: string;
  updatedAt: string;
  title: string;
  date: string;
  passage: string;
}

export interface ChatMessage {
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


