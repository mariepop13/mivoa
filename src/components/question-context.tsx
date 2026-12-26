import { createContext } from 'react';

export const QuestionContext = createContext<{ question: string; setQuestion: (text: string) => void }>({
  question: '', setQuestion: () => undefined,
});
