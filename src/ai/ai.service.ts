import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  McqSelectionMode,
  QuestionType,
} from '../common/enums/domain.enums.js';

export interface GeneratedQuestionDraft {
  type: QuestionType;
  prompt: string;
  points: number;
  selectionMode?: McqSelectionMode;
  options?: { id: string; text: string }[];
  correctOptionIds?: string[];
  gradingGuidelines?: string;
}

export interface ExplainGradingSuggestion {
  suggestedPoints: number;
  suggestedComment: string;
  source: 'ai' | 'simulation';
}

@Injectable()
export class AiService {
  constructor(private readonly configService: ConfigService) {}

  async generateQuizDraft(params: {
    topic: string;
    questionCount: number;
    questionMode: 'MCQ' | 'EXPLAIN' | 'MIXED';
  }): Promise<{
    questions: GeneratedQuestionDraft[];
    source: 'ai' | 'simulation';
  }> {
    const apiKey = this.configService.get<string>('AI_API_KEY')?.trim();
    if (apiKey) {
      try {
        const aiQuestions = await this.callOpenAiForQuiz(apiKey, params);
        if (aiQuestions.length > 0) {
          return { questions: aiQuestions, source: 'ai' };
        }
      } catch {
        // Fallback to deterministic local simulation if external AI fails
      }
    }

    return {
      questions: this.simulateQuizDraft(params),
      source: 'simulation',
    };
  }

  async suggestExplainGrade(params: {
    prompt: string;
    maxPoints: number;
    gradingGuidelines?: string;
    studentAnswer: string;
  }): Promise<ExplainGradingSuggestion> {
    const apiKey = this.configService.get<string>('AI_API_KEY')?.trim();
    if (apiKey) {
      try {
        const suggestion = await this.callOpenAiForGrading(apiKey, params);
        if (suggestion) {
          return { ...suggestion, source: 'ai' };
        }
      } catch {
        // Fallback to deterministic local simulation
      }
    }

    return this.simulateExplainGrade(params);
  }

  private simulateQuizDraft(params: {
    topic: string;
    questionCount: number;
    questionMode: 'MCQ' | 'EXPLAIN' | 'MIXED';
  }): GeneratedQuestionDraft[] {
    const questions: GeneratedQuestionDraft[] = [];
    for (let i = 0; i < params.questionCount; i++) {
      const index = i + 1;
      const isMcq =
        params.questionMode === 'MCQ' ||
        (params.questionMode === 'MIXED' && i % 2 === 0);

      if (isMcq) {
        const isMultiple = i % 3 === 1;
        questions.push({
          type: QuestionType.MCQ,
          prompt: `[${params.topic}] Question QCM #${index} : Quelle affirmation décrit le mieux un concept clé de ${params.topic} ?`,
          points: 2,
          selectionMode: isMultiple
            ? McqSelectionMode.MULTIPLE
            : McqSelectionMode.SINGLE,
          options: [
            { id: 'a', text: `Principe fondamental A de ${params.topic}` },
            { id: 'b', text: `Bonne pratique B liée à ${params.topic}` },
            { id: 'c', text: `Affirmation incorrecte C` },
            { id: 'd', text: `Contre-exemple D hors périmètre` },
          ],
          correctOptionIds: isMultiple ? ['a', 'b'] : ['a'],
        });
      } else {
        questions.push({
          type: QuestionType.EXPLAIN,
          prompt: `[${params.topic}] Question ouverte #${index} : Expliquez avec vos propres mots un mécanisme essentiel de ${params.topic} et donnez un cas d'usage.`,
          points: 4,
          gradingGuidelines: `Attendre une définition claire liée à ${params.topic}, une explication structurée et un exemple concret.`,
        });
      }
    }
    return questions;
  }

  private simulateExplainGrade(params: {
    prompt: string;
    maxPoints: number;
    gradingGuidelines?: string;
    studentAnswer: string;
  }): ExplainGradingSuggestion {
    const words = params.studentAnswer.trim().split(/\s+/).filter(Boolean);
    const ratio = words.length >= 25 ? 0.85 : words.length >= 10 ? 0.6 : 0.25;
    const suggestedPoints = Math.min(
      params.maxPoints,
      Math.max(0, Math.round(params.maxPoints * ratio * 2) / 2),
    );

    const suggestedComment =
      words.length >= 25
        ? 'Réponse détaillée et structurée. Proposition générée par simulation IA : à valider ou ajuster par le formateur.'
        : words.length >= 10
          ? 'Réponse partielle mais pertinente. Proposition générée par simulation IA : vérifier la précision technique.'
          : 'Réponse trop succincte par rapport aux attentes. Proposition générée par simulation IA : à valider par le formateur.';

    return {
      suggestedPoints,
      suggestedComment,
      source: 'simulation',
    };
  }

  private async callOpenAiForQuiz(
    apiKey: string,
    params: {
      topic: string;
      questionCount: number;
      questionMode: 'MCQ' | 'EXPLAIN' | 'MIXED';
    },
  ): Promise<GeneratedQuestionDraft[]> {
    const baseUrl = this.configService.get<string>(
      'AI_BASE_URL',
      'https://api.openai.com/v1',
    );
    const model = this.configService.get<string>('AI_MODEL', 'gpt-4o-mini');

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Return JSON: { "questions": [ { "type": "MCQ"|"EXPLAIN", "prompt": string, "points": number, "selectionMode": "SINGLE"|"MULTIPLE", "options": [{"id":"a","text":"..."}], "correctOptionIds": ["a"], "gradingGuidelines": string } ] }',
          },
          {
            role: 'user',
            content: `Generate ${params.questionCount} ${params.questionMode} questions on topic "${params.topic}".`,
          },
        ],
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return [];
    const parsed = JSON.parse(content) as {
      questions?: GeneratedQuestionDraft[];
    };
    return Array.isArray(parsed.questions) ? parsed.questions : [];
  }

  private async callOpenAiForGrading(
    apiKey: string,
    params: {
      prompt: string;
      maxPoints: number;
      gradingGuidelines?: string;
      studentAnswer: string;
    },
  ): Promise<{ suggestedPoints: number; suggestedComment: string } | null> {
    const baseUrl = this.configService.get<string>(
      'AI_BASE_URL',
      'https://api.openai.com/v1',
    );
    const model = this.configService.get<string>('AI_MODEL', 'gpt-4o-mini');

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Return JSON: { "suggestedPoints": number, "suggestedComment": string }',
          },
          {
            role: 'user',
            content: `Question: ${params.prompt}\nMax points: ${params.maxPoints}\nGuidelines: ${params.gradingGuidelines ?? 'N/A'}\nStudent answer: ${params.studentAnswer}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as {
      suggestedPoints?: number;
      suggestedComment?: string;
    };
    if (
      typeof parsed.suggestedPoints !== 'number' ||
      typeof parsed.suggestedComment !== 'string'
    ) {
      return null;
    }
    return {
      suggestedPoints: Math.min(
        params.maxPoints,
        Math.max(0, parsed.suggestedPoints),
      ),
      suggestedComment: parsed.suggestedComment,
    };
  }
}
