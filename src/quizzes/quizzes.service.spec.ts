import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import {
  McqSelectionMode,
  QuestionType,
  QuizStatus,
  UserRole,
} from '../common/enums/domain.enums.js';
import { QuizzesService } from './quizzes.service.js';

function makeService(overrides?: { quiz?: any; questions?: any[] }) {
  const quizDoc = overrides?.quiz ?? {
    _id: new Types.ObjectId(),
    title: 'Test Quiz',
    classId: new Types.ObjectId(),
    teacherId: new Types.ObjectId(),
    status: QuizStatus.DRAFT,
    save: vi.fn().mockImplementation(function (this: any) {
      return Promise.resolve(this);
    }),
  };

  const quizModel = {
    findById: vi
      .fn()
      .mockReturnValue({ exec: vi.fn().mockResolvedValue(quizDoc) }),
    create: vi.fn(),
  } as any;

  const questionModel = {
    find: vi.fn().mockReturnValue({
      sort: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(overrides?.questions ?? []),
      }),
    }),
    countDocuments: vi
      .fn()
      .mockReturnValue({ exec: vi.fn().mockResolvedValue(0) }),
    create: vi.fn().mockImplementation((doc) => Promise.resolve(doc)),
  } as any;

  const classesService = {
    assertTeacherOwnsClass: vi.fn().mockResolvedValue({}),
    assertStudentMember: vi.fn().mockResolvedValue({}),
  } as any;

  const aiService = {} as any;

  const service = new QuizzesService(
    quizModel,
    questionModel,
    classesService,
    aiService,
  );
  return { service, quizDoc, questionModel };
}

describe('QuizzesService', () => {
  it('rejects publishing a quiz with 0 questions', async () => {
    const teacherId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: new Types.ObjectId(),
        teacherId,
        status: QuizStatus.DRAFT,
      },
      questions: [],
    });

    await expect(
      service.publishQuiz(
        new Types.ObjectId().toString(),
        teacherId.toString(),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forbids adding questions once quiz is published', async () => {
    const teacherId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: new Types.ObjectId(),
        teacherId,
        status: QuizStatus.PUBLISHED,
      },
    });

    await expect(
      service.addQuestion(
        new Types.ObjectId().toString(),
        teacherId.toString(),
        {
          type: QuestionType.EXPLAIN,
          prompt: 'Explain DI',
          points: 5,
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects SINGLE-choice MCQ with multiple correctOptionIds', async () => {
    const teacherId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: new Types.ObjectId(),
        teacherId,
        status: QuizStatus.DRAFT,
      },
    });

    await expect(
      service.addQuestion(
        new Types.ObjectId().toString(),
        teacherId.toString(),
        {
          type: QuestionType.MCQ,
          prompt: 'Pick one',
          points: 2,
          selectionMode: McqSelectionMode.SINGLE,
          options: [
            { id: 'a', text: 'Option A' },
            { id: 'b', text: 'Option B' },
          ],
          correctOptionIds: ['a', 'b'],
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects MCQ with duplicate option texts', async () => {
    const teacherId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: new Types.ObjectId(),
        teacherId,
        status: QuizStatus.DRAFT,
      },
    });

    await expect(
      service.addQuestion(
        new Types.ObjectId().toString(),
        teacherId.toString(),
        {
          type: QuestionType.MCQ,
          prompt: 'Pick one',
          points: 2,
          selectionMode: McqSelectionMode.SINGLE,
          options: [
            { id: 'a', text: 'Same' },
            { id: 'b', text: 'same' },
          ],
          correctOptionIds: ['a'],
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('strips correctOptionIds and gradingGuidelines for students', async () => {
    const quizId = new Types.ObjectId();
    const classId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: quizId,
        classId,
        teacherId: new Types.ObjectId(),
        status: QuizStatus.PUBLISHED,
      },
      questions: [
        {
          _id: new Types.ObjectId(),
          quizId,
          type: QuestionType.MCQ,
          prompt: 'Q1',
          points: 2,
          order: 1,
          selectionMode: McqSelectionMode.SINGLE,
          options: [
            { id: 'a', text: 'Yes' },
            { id: 'b', text: 'No' },
          ],
          correctOptionIds: ['a'],
        },
        {
          _id: new Types.ObjectId(),
          quizId,
          type: QuestionType.EXPLAIN,
          prompt: 'Q2',
          points: 4,
          order: 2,
          gradingGuidelines: 'Secret rubric',
        },
      ],
    });

    const result = await service.getQuizDetails(quizId.toString(), {
      userId: new Types.ObjectId().toString(),
      email: 'student@test.local',
      name: 'Student',
      role: UserRole.STUDENT,
    });

    expect(result.questions).toHaveLength(2);
    expect((result.questions[0] as any).correctOptionIds).toBeUndefined();
    expect((result.questions[1] as any).gradingGuidelines).toBeUndefined();
  });

  it('forbids students from viewing DRAFT quizzes', async () => {
    const quizId = new Types.ObjectId();
    const { service } = makeService({
      quiz: {
        _id: quizId,
        classId: new Types.ObjectId(),
        teacherId: new Types.ObjectId(),
        status: QuizStatus.DRAFT,
      },
    });

    await expect(
      service.getQuizDetails(quizId.toString(), {
        userId: new Types.ObjectId().toString(),
        email: 'student@test.local',
        name: 'Student',
        role: UserRole.STUDENT,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
