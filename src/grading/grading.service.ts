import { Injectable } from '@nestjs/common';

@Injectable()
export class GradingService {
  /**
   * Deterministic all-or-nothing MCQ scoring.
   * Points are awarded if and only if the exact set of correct options is selected.
   */
  scoreMcq(
    selectedOptionIds: string[],
    correctOptionIds: string[],
    maxPoints: number,
  ): { isCorrect: boolean; earnedPoints: number } {
    const selectedSet = new Set(selectedOptionIds.map((id) => id.trim()));
    const correctSet = new Set(correctOptionIds.map((id) => id.trim()));

    const isCorrect =
      selectedSet.size === correctSet.size &&
      [...correctSet].every((id) => selectedSet.has(id));

    return {
      isCorrect,
      earnedPoints: isCorrect ? maxPoints : 0,
    };
  }

  computeTotals(
    answers: { maxPoints: number; earnedPoints: number | null }[],
  ): {
    totalScore: number;
    maxScore: number;
    percentage: number;
    allGraded: boolean;
  } {
    let totalScore = 0;
    let maxScore = 0;
    let allGraded = true;

    for (const answer of answers) {
      maxScore += answer.maxPoints;
      if (answer.earnedPoints === null || answer.earnedPoints === undefined) {
        allGraded = false;
      } else {
        totalScore += answer.earnedPoints;
      }
    }

    const percentage =
      maxScore > 0 ? Math.round((totalScore / maxScore) * 10000) / 100 : 0;

    return {
      totalScore: Math.round(totalScore * 100) / 100,
      maxScore: Math.round(maxScore * 100) / 100,
      percentage,
      allGraded,
    };
  }
}
