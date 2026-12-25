import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AiService } from '../ai/ai.service.js';
import { ClassesService } from '../classes/classes.service.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import {
  AttemptStatus,
  McqSelectionMode,
  QuestionType,
  QuizStatus,
  UserRole,
} from '../common/enums/domain.enums.js';
import { GradingService } from '../grading/grading.service.js';
import { QuizzesService } from '../quizzes/quizzes.service.js';
import { QuestionDocument } from '../quizzes/schemas/question.schema.js';
import { AiSuggestGradeDto } from './dto/ai-suggest-grade.dto.js';
import { GradeAttemptDto } from './dto/grade-attempt.dto.js';
import { SubmitAttemptDto } from './dto/submit-attempt.dto.js';
import {
  Attempt,
  AttemptAnswer,
  AttemptDocument,
} from './schemas/attempt.schema.js';

@Injectable()
export class AttemptsService {
  constructor(
    @InjectModel(Attempt.name)
    private readonly attemptModel: Model<AttemptDocument>,
    private readonly quizzesService: QuizzesService,
    private readonly classesService: ClassesService,
    private readonly gradingService: GradingService,
    private readonly aiService: AiService,
  ) {}

  async submitAttempt(
    quizId: string,
    studentId: string,
    dto: SubmitAttemptDto,
  ): Promise<AttemptDocument> {
    const quiz = await this.quizzesService.findQuizOrFail(quizId);

    if (quiz.status !== QuizStatus.PUBLISHED) {
      throw new ConflictException(
        `Quiz is not open for submissions (status: ${quiz.status})`,
      );
    }

    await this.classesService.assertStudentMember(
      quiz.classId.toString(),
      studentId,
    );

    const existing = await this.attemptModel
      .findOne({
        quizId: new Types.ObjectId(quizId),
        studentId: new Types.ObjectId(studentId),
      })
      .exec();
    if (existing) {
      throw new ConflictException(
        'You have already submitted an attempt for this quiz',
      );
    }

    const questions = await this.quizzesService.getQuestionsForQuiz(quizId);
    if (questions.length === 0) {
      throw new BadRequestException('Quiz has no questions');
    }

    const answerMap = new Map<string, (typeof dto.answers)[number]>();
    for (const ans of dto.answers) {
      if (answerMap.has(ans.questionId)) {
        throw new BadRequestException(
          `Duplicate answer for question ${ans.questionId}`,
        );
      }
      answerMap.set(ans.questionId, ans);
    }

    const questionIds = new Set(questions.map((q) => q._id.toString()));
    for (const qId of answerMap.keys()) {
      if (!questionIds.has(qId)) {
        throw new BadRequestException(
          `Question ${qId} does not belong to this quiz`,
        );
      }
    }

    const gradedAnswers: AttemptAnswer[] = [];
    for (const q of questions) {
      const submitted = answerMap.get(q._id.toString());
      if (!submitted) {
        throw new BadRequestException(
          `Missing answer for question ${q._id.toString()}`,
        );
      }

      if (q.type === QuestionType.MCQ) {
        gradedAnswers.push(
          this.buildMcqAttemptAnswer(q, submitted.selectedOptionIds),
        );
      } else {
        const text = submitted.textAnswer?.trim();
        if (!text) {
          throw new BadRequestException(
            `textAnswer is required for EXPLAIN question ${q._id.toString()}`,
          );
        }
        gradedAnswers.push({
          questionId: q._id,
          questionType: QuestionType.EXPLAIN,
          textAnswer: text,
          maxPoints: q.points,
          earnedPoints: null,
          isCorrect: null,
        });
      }
    }

    const totals = this.gradingService.computeTotals(gradedAnswers);
    const status = totals.allGraded
      ? AttemptStatus.GRADED
      : AttemptStatus.PENDING_GRADING;

    return this.attemptModel.create({
      quizId: quiz._id,
      classId: quiz.classId,
      studentId: new Types.ObjectId(studentId),
      status,
      answers: gradedAnswers,
      totalScore: totals.totalScore,
      maxScore: totals.maxScore,
      percentage: totals.percentage,
      submittedAt: new Date(),
      gradedAt: totals.allGraded ? new Date() : undefined,
    });
  }

  async gradeExplainAnswers(
    attemptId: string,
    teacherId: string,
    dto: GradeAttemptDto,
  ): Promise<AttemptDocument> {
    const attempt = await this.findAttemptOrFail(attemptId);
    await this.quizzesService.assertTeacherOwnsQuiz(
      attempt.quizId.toString(),
      teacherId,
    );

    const now = new Date();
    for (const item of dto.grades) {
      const answer = attempt.answers.find(
        (a) => a.questionId.toString() === item.questionId,
      );
      if (!answer) {
        throw new BadRequestException(
          `Question ${item.questionId} not found in this attempt`,
        );
      }
      if (answer.questionType !== QuestionType.EXPLAIN) {
        throw new BadRequestException(
          `Question ${item.questionId} is not an EXPLAIN question`,
        );
      }
      if (item.earnedPoints < 0 || item.earnedPoints > answer.maxPoints) {
        throw new BadRequestException(
          `earnedPoints for question ${item.questionId} must be between 0 and ${answer.maxPoints}`,
        );
      }

      answer.earnedPoints = item.earnedPoints;
      answer.teacherComment = item.comment?.trim();
      answer.gradedAt = now;
    }

    const totals = this.gradingService.computeTotals(attempt.answers);
    attempt.totalScore = totals.totalScore;
    attempt.maxScore = totals.maxScore;
    attempt.percentage = totals.percentage;

    if (totals.allGraded) {
      attempt.status = AttemptStatus.GRADED;
      attempt.gradedAt = now;
    } else {
      attempt.status = AttemptStatus.PENDING_GRADING;
    }

    return attempt.save();
  }

  async suggestExplainGrades(
    attemptId: string,
    teacherId: string,
    dto: AiSuggestGradeDto,
  ) {
    const attempt = await this.findAttemptOrFail(attemptId);
    await this.quizzesService.assertTeacherOwnsQuiz(
      attempt.quizId.toString(),
      teacherId,
    );

    const questions = await this.quizzesService.getQuestionsForQuiz(
      attempt.quizId.toString(),
    );
    const questionMap = new Map(questions.map((q) => [q._id.toString(), q]));

    const targets = attempt.answers.filter((a) => {
      if (a.questionType !== QuestionType.EXPLAIN) return false;
      if (dto.questionId) return a.questionId.toString() === dto.questionId;
      return a.earnedPoints === null;
    });

    if (targets.length === 0) {
      throw new BadRequestException(
        'No matching EXPLAIN answers found for AI suggestion',
      );
    }

    const suggestions = [];
    for (const answer of targets) {
      const q = questionMap.get(answer.questionId.toString());
      const suggestion = await this.aiService.suggestExplainGrade({
        prompt: q?.prompt ?? '',
        maxPoints: answer.maxPoints,
        gradingGuidelines: q?.gradingGuidelines,
        studentAnswer: answer.textAnswer ?? '',
      });
      answer.aiSuggestedPoints = suggestion.suggestedPoints;
      answer.aiSuggestedComment = suggestion.suggestedComment;
      suggestions.push({
        questionId: answer.questionId.toString(),
        ...suggestion,
      });
    }

    await attempt.save();
    return {
      attemptId: attempt._id.toString(),
      note: 'Suggestions require teacher validation via PATCH /attempts/:id/grade before finalization.',
      suggestions,
    };
  }

  async listQuizAttempts(quizId: string, teacherId: string) {
    await this.quizzesService.assertTeacherOwnsQuiz(quizId, teacherId);
    return this.attemptModel
      .find({ quizId: new Types.ObjectId(quizId) })
      .populate('studentId', 'name email role')
      .sort({ submittedAt: -1 })
      .exec();
  }

  async listStudentFinalizedResults(studentId: string) {
    return this.attemptModel
      .find({
        studentId: new Types.ObjectId(studentId),
        status: AttemptStatus.GRADED,
      })
      .populate('quizId', 'title description classId')
      .sort({ gradedAt: -1 })
      .exec();
  }

  async getAttemptDetails(attemptId: string, user: AuthenticatedUser) {
    const attempt = await this.findAttemptOrFail(attemptId);

    if (user.role === UserRole.TEACHER) {
      await this.quizzesService.assertTeacherOwnsQuiz(
        attempt.quizId.toString(),
        user.userId,
      );
      return attempt;
    }

    if (attempt.studentId.toString() !== user.userId) {
      throw new ForbiddenException('You can only view your own results');
    }

    if (attempt.status !== AttemptStatus.GRADED) {
      throw new ForbiddenException(
        'Attempt is pending manual grading and results are not finalized yet',
      );
    }

    return attempt;
  }

  private async findAttemptOrFail(attemptId: string): Promise<AttemptDocument> {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) {
      throw new NotFoundException('Attempt not found');
    }
    return attempt;
  }

  private buildMcqAttemptAnswer(
    question: QuestionDocument,
    selectedOptionIds?: string[],
  ): AttemptAnswer {
    if (!selectedOptionIds || selectedOptionIds.length === 0) {
      throw new BadRequestException(
        `selectedOptionIds is required for MCQ question ${question._id.toString()}`,
      );
    }

    const validIds = new Set((question.options ?? []).map((o) => o.id));
    for (const selectedId of selectedOptionIds) {
      if (!validIds.has(selectedId)) {
        throw new BadRequestException(
          `Option "${selectedId}" does not exist on question ${question._id.toString()}`,
        );
      }
    }

    if (
      question.selectionMode === McqSelectionMode.SINGLE &&
      new Set(selectedOptionIds).size !== 1
    ) {
      throw new BadRequestException(
        `SINGLE-choice question ${question._id.toString()} requires exactly 1 selected option`,
      );
    }

    const { isCorrect, earnedPoints } = this.gradingService.scoreMcq(
      selectedOptionIds,
      question.correctOptionIds ?? [],
      question.points,
    );

    return {
      questionId: question._id,
      questionType: QuestionType.MCQ,
      selectedOptionIds: [...new Set(selectedOptionIds)],
      maxPoints: question.points,
      earnedPoints,
      isCorrect,
      gradedAt: new Date(),
    };
  }
}
