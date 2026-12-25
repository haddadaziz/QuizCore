import { describe, expect, it } from 'vitest';
import { GradingService } from './grading.service.js';

describe('GradingService', () => {
  const service = new GradingService();

  describe('scoreMcq (deterministic all-or-nothing)', () => {
    it('awards full points for exact single-choice match', () => {
      const res = service.scoreMcq(['a'], ['a'], 2);
      expect(res).toEqual({ isCorrect: true, earnedPoints: 2 });
    });

    it('awards 0 points for wrong single-choice answer', () => {
      const res = service.scoreMcq(['b'], ['a'], 2);
      expect(res).toEqual({ isCorrect: false, earnedPoints: 0 });
    });

    it('awards full points for exact multiple-choice match regardless of order', () => {
      const res = service.scoreMcq(['b', 'a'], ['a', 'b'], 3);
      expect(res).toEqual({ isCorrect: true, earnedPoints: 3 });
    });

    it('awards 0 points for partial multiple-choice selection (no partial credit)', () => {
      const res = service.scoreMcq(['a'], ['a', 'b'], 3);
      expect(res).toEqual({ isCorrect: false, earnedPoints: 0 });
    });

    it('awards 0 points when an extra wrong option is selected', () => {
      const res = service.scoreMcq(['a', 'b', 'c'], ['a', 'b'], 3);
      expect(res).toEqual({ isCorrect: false, earnedPoints: 0 });
    });
  });

  describe('computeTotals', () => {
    it('marks allGraded=false when any answer has earnedPoints=null', () => {
      const res = service.computeTotals([
        { maxPoints: 2, earnedPoints: 2 },
        { maxPoints: 5, earnedPoints: null },
      ]);
      expect(res).toEqual({
        totalScore: 2,
        maxScore: 7,
        percentage: 28.57,
        allGraded: false,
      });
    });

    it('computes final percentage when all answers are graded', () => {
      const res = service.computeTotals([
        { maxPoints: 2, earnedPoints: 2 },
        { maxPoints: 3, earnedPoints: 0 },
        { maxPoints: 5, earnedPoints: 4 },
      ]);
      expect(res).toEqual({
        totalScore: 6,
        maxScore: 10,
        percentage: 60,
        allGraded: true,
      });
    });
  });
});
