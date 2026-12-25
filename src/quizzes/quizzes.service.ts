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
  McqSelectionMode,
  QuestionType,
  QuizStatus,
  UserRole,
} from '../common/enums/domain.enums.js';
import { CreateQuestionDto } from './dto/create-question.dto.js';
import { CreateQuizDto } from './dto/create-quiz.dto.js';
import { GenerateAiQuizDto } from './dto/generate-ai-quiz.dto.js';
import { UpdateQuestionDto } from './dto/update-question.dto.js';
import { UpdateQuizDto } from './dto/update-quiz.dto.js';
import { Question, QuestionDocument } from './schemas/question.schema.js';
import { Quiz, QuizDocument } from './schemas/quiz.schema.js';

@Injectable()
export class QuizzesService {
  constructor(
    @InjectModel(Quiz.name) private readonly quizModel: Model<QuizDocument>,
    @InjectModel(Question.name)
    private readonly questionModel: Model<QuestionDocument>,
    private readonly classesService: ClassesService,
    private readonly aiService: AiService,
  ) {}

  async createQuiz(
    classId: string,
    teacherId: string,
    dto: CreateQuizDto,
  ): Promise<QuizDocument> {
    await this.classesService.assertTeacherOwnsClass(classId, teacherId);
    return this.quizModel.create({
      title: dto.title.trim(),
      description: dto.description?.trim(),
      classId: new Types.ObjectId(classId),
      teacherId: new Types.ObjectId(teacherId),
      status: QuizStatus.DRAFT,
    });
  }

  async generateAiDraft(
    classId: string,
    teacherId: string,
    dto: GenerateAiQuizDto,
  ) {
    await this.classesService.assertTeacherOwnsClass(classId, teacherId);
    const { questions: drafts, source } =
      await this.aiService.generateQuizDraft({
        topic: dto.topic,
        questionCount: dto.questionCount,
        questionMode: dto.questionMode,
      });

    const quiz = await this.quizModel.create({
      title: dto.title?.trim() || `Quiz IA : ${dto.topic.trim()}`,
      description: `Brouillon généré (${source}) sur le thème : ${dto.topic.trim()}`,
      classId: new Types.ObjectId(classId),
      teacherId: new Types.ObjectId(teacherId),
      status: QuizStatus.DRAFT,
    });

    const createdQuestions = await Promise.all(
      drafts.map((q, idx) =>
        this.questionModel.create({
          quizId: quiz._id,
          type: q.type,
          prompt: q.prompt,
          points: q.points,
          order: idx + 1,
          selectionMode: q.selectionMode,
          options: q.options,
          correctOptionIds: q.correctOptionIds,
          gradingGuidelines: q.gradingGuidelines,
        }),
      ),
    );

    return {
      source,
      quiz,
      questions: createdQuestions,
    };
  }

  async listClassQuizzes(classId: string, user: AuthenticatedUser) {
    if (user.role === UserRole.TEACHER) {
      await this.classesService.assertTeacherOwnsClass(classId, user.userId);
      return this.quizModel
        .find({ classId: new Types.ObjectId(classId) })
        .sort({ createdAt: -1 })
        .exec();
    }

    await this.classesService.assertStudentMember(classId, user.userId);
    return this.quizModel
      .find({
        classId: new Types.ObjectId(classId),
        status: QuizStatus.PUBLISHED,
      })
      .sort({ publishedAt: -1 })
      .exec();
  }

  async getQuizDetails(quizId: string, user: AuthenticatedUser) {
    const quiz = await this.findQuizOrFail(quizId);

    if (user.role === UserRole.TEACHER) {
      if (quiz.teacherId.toString() !== user.userId) {
        throw new ForbiddenException('You do not own this quiz');
      }
      const questions = await this.getQuestionsForQuiz(quizId);
      return { quiz, questions };
    }

    await this.classesService.assertStudentMember(
      quiz.classId.toString(),
      user.userId,
    );
    if (quiz.status !== QuizStatus.PUBLISHED) {
      throw new ForbiddenException('This quiz is not currently published');
    }

    const questions = await this.getQuestionsForQuiz(quizId);
    const sanitizedQuestions = questions.map((q) => ({
      _id: q._id,
      quizId: q.quizId,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      order: q.order,
      selectionMode: q.selectionMode,
      options: q.options,
    }));

    return { quiz, questions: sanitizedQuestions };
  }

  async updateQuiz(
    quizId: string,
    teacherId: string,
    dto: UpdateQuizDto,
  ): Promise<QuizDocument> {
    const quiz = await this.assertTeacherOwnsDraftQuiz(quizId, teacherId);
    if (dto.title !== undefined) {
      quiz.title = dto.title.trim();
    }
    if (dto.description !== undefined) {
      quiz.description = dto.description.trim();
    }
    return quiz.save();
  }

  async addQuestion(
    quizId: string,
    teacherId: string,
    dto: CreateQuestionDto,
  ): Promise<QuestionDocument> {
    await this.assertTeacherOwnsDraftQuiz(quizId, teacherId);
    this.validateQuestionPayload(dto);

    const existingCount = await this.questionModel
      .countDocuments({ quizId: new Types.ObjectId(quizId) })
      .exec();

    return this.questionModel.create({
      quizId: new Types.ObjectId(quizId),
      type: dto.type,
      prompt: dto.prompt.trim(),
      points: dto.points,
      order: dto.order ?? existingCount + 1,
      selectionMode:
        dto.type === QuestionType.MCQ ? dto.selectionMode : undefined,
      options:
        dto.type === QuestionType.MCQ
          ? dto.options?.map((o) => ({
              id: o.id.trim(),
              text: o.text.trim(),
            }))
          : undefined,
      correctOptionIds:
        dto.type === QuestionType.MCQ ? dto.correctOptionIds : undefined,
      gradingGuidelines:
        dto.type === QuestionType.EXPLAIN
          ? dto.gradingGuidelines?.trim()
          : undefined,
    });
  }

  async updateQuestion(
    quizId: string,
    questionId: string,
    teacherId: string,
    dto: UpdateQuestionDto,
  ): Promise<QuestionDocument> {
    await this.assertTeacherOwnsDraftQuiz(quizId, teacherId);
    const question = await this.questionModel
      .findOne({
        _id: new Types.ObjectId(questionId),
        quizId: new Types.ObjectId(quizId),
      })
      .exec();

    if (!question) {
      throw new NotFoundException('Question not found in this quiz');
    }

    const merged: CreateQuestionDto = {
      type: dto.type ?? question.type,
      prompt: dto.prompt ?? question.prompt,
      points: dto.points ?? question.points,
      order: dto.order ?? question.order,
      selectionMode: dto.selectionMode ?? question.selectionMode,
      options: dto.options ?? question.options,
      correctOptionIds: dto.correctOptionIds ?? question.correctOptionIds,
      gradingGuidelines: dto.gradingGuidelines ?? question.gradingGuidelines,
    };

    this.validateQuestionPayload(merged);

    question.type = merged.type;
    question.prompt = merged.prompt.trim();
    question.points = merged.points;
    question.order = merged.order ?? question.order;

    if (merged.type === QuestionType.MCQ) {
      question.selectionMode = merged.selectionMode;
      question.options = merged.options?.map((o) => ({
        id: o.id.trim(),
        text: o.text.trim(),
      }));
      question.correctOptionIds = merged.correctOptionIds;
      question.gradingGuidelines = undefined;
    } else {
      question.selectionMode = undefined;
      question.options = undefined;
      question.correctOptionIds = undefined;
      question.gradingGuidelines = merged.gradingGuidelines?.trim();
    }

    return question.save();
  }

  async deleteQuestion(
    quizId: string,
    questionId: string,
    teacherId: string,
  ): Promise<{ deleted: true; questionId: string }> {
    await this.assertTeacherOwnsDraftQuiz(quizId, teacherId);
    const res = await this.questionModel
      .deleteOne({
        _id: new Types.ObjectId(questionId),
        quizId: new Types.ObjectId(quizId),
      })
      .exec();

    if (res.deletedCount === 0) {
      throw new NotFoundException('Question not found in this quiz');
    }
    return { deleted: true, questionId };
  }

  async publishQuiz(quizId: string, teacherId: string): Promise<QuizDocument> {
    const quiz = await this.assertTeacherOwnsQuiz(quizId, teacherId);
    if (quiz.status !== QuizStatus.DRAFT) {
      throw new ConflictException(
        `Only DRAFT quizzes can be published (current status: ${quiz.status})`,
      );
    }

    const questions = await this.getQuestionsForQuiz(quizId);
    if (questions.length === 0) {
      throw new BadRequestException(
        'Cannot publish a quiz without at least one valid question',
      );
    }

    quiz.status = QuizStatus.PUBLISHED;
    quiz.publishedAt = new Date();
    return quiz.save();
  }

  async closeQuiz(quizId: string, teacherId: string): Promise<QuizDocument> {
    const quiz = await this.assertTeacherOwnsQuiz(quizId, teacherId);
    if (quiz.status !== QuizStatus.PUBLISHED) {
      throw new ConflictException(
        `Only PUBLISHED quizzes can be closed (current status: ${quiz.status})`,
      );
    }

    quiz.status = QuizStatus.CLOSED;
    quiz.closedAt = new Date();
    return quiz.save();
  }

  async findQuizOrFail(quizId: string): Promise<QuizDocument> {
    const quiz = await this.quizModel.findById(quizId).exec();
    if (!quiz) {
      throw new NotFoundException('Quiz not found');
    }
    return quiz;
  }

  async assertTeacherOwnsQuiz(
    quizId: string,
    teacherId: string,
  ): Promise<QuizDocument> {
    const quiz = await this.findQuizOrFail(quizId);
    if (quiz.teacherId.toString() !== teacherId) {
      throw new ForbiddenException('You do not own this quiz');
    }
    return quiz;
  }

  async getQuestionsForQuiz(quizId: string): Promise<QuestionDocument[]> {
    return this.questionModel
      .find({ quizId: new Types.ObjectId(quizId) })
      .sort({ order: 1, createdAt: 1 })
      .exec();
  }

  private async assertTeacherOwnsDraftQuiz(
    quizId: string,
    teacherId: string,
  ): Promise<QuizDocument> {
    const quiz = await this.assertTeacherOwnsQuiz(quizId, teacherId);
    if (quiz.status !== QuizStatus.DRAFT) {
      throw new ConflictException(
        'Quiz content is frozen and cannot be modified after publication',
      );
    }
    return quiz;
  }

  private validateQuestionPayload(dto: CreateQuestionDto): void {
    if (dto.points <= 0) {
      throw new BadRequestException(
        'Question points must be strictly positive',
      );
    }

    if (dto.type === QuestionType.MCQ) {
      if (!dto.selectionMode) {
        throw new BadRequestException(
          'selectionMode (SINGLE or MULTIPLE) is required for MCQ questions',
        );
      }
      if (!dto.options || dto.options.length < 2) {
        throw new BadRequestException(
          'MCQ questions must have at least 2 options',
        );
      }

      const ids = dto.options.map((o) => o.id.trim());
      if (new Set(ids).size !== ids.length) {
        throw new BadRequestException('MCQ option IDs must be distinct');
      }

      const texts = dto.options.map((o) => o.text.trim().toLowerCase());
      if (new Set(texts).size !== texts.length) {
        throw new BadRequestException('MCQ option texts must be distinct');
      }

      if (!dto.correctOptionIds || dto.correctOptionIds.length === 0) {
        throw new BadRequestException(
          'MCQ questions must specify at least one correctOptionId',
        );
      }

      const uniqueCorrect = new Set(dto.correctOptionIds);
      if (uniqueCorrect.size !== dto.correctOptionIds.length) {
        throw new BadRequestException(
          'correctOptionIds must not contain duplicates',
        );
      }

      const optionIdSet = new Set(ids);
      for (const cid of dto.correctOptionIds) {
        if (!optionIdSet.has(cid)) {
          throw new BadRequestException(
            `correctOptionId "${cid}" does not match any option id`,
          );
        }
      }

      if (
        dto.selectionMode === McqSelectionMode.SINGLE &&
        dto.correctOptionIds.length !== 1
      ) {
        throw new BadRequestException(
          'SINGLE-choice MCQ must have exactly 1 correctOptionId',
        );
      }
    }
  }
}
