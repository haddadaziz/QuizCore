import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  AttemptStatus,
  QuestionType,
} from '../../common/enums/domain.enums.js';

export type AttemptDocument = HydratedDocument<Attempt>;

@Schema({ _id: false })
export class AttemptAnswer {
  @Prop({ type: Types.ObjectId, ref: 'Question', required: true })
  questionId: Types.ObjectId;

  @Prop({ type: String, enum: QuestionType, required: true })
  questionType: QuestionType;

  @Prop({ type: [String], default: undefined })
  selectedOptionIds?: string[];

  @Prop({ trim: true })
  textAnswer?: string;

  @Prop({ required: true })
  maxPoints: number;

  @Prop({ type: Number, default: null })
  earnedPoints: number | null;

  @Prop({ type: Boolean, default: null })
  isCorrect: boolean | null;

  @Prop({ trim: true })
  teacherComment?: string;

  @Prop({ type: Number, default: null })
  aiSuggestedPoints?: number | null;

  @Prop({ trim: true })
  aiSuggestedComment?: string;

  @Prop()
  gradedAt?: Date;
}

export const AttemptAnswerSchema = SchemaFactory.createForClass(AttemptAnswer);

@Schema({ timestamps: true })
export class Attempt {
  @Prop({ type: Types.ObjectId, ref: 'Quiz', required: true })
  quizId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Class', required: true, index: true })
  classId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  studentId: Types.ObjectId;

  @Prop({
    type: String,
    enum: AttemptStatus,
    required: true,
    default: AttemptStatus.SUBMITTED,
    index: true,
  })
  status: AttemptStatus;

  @Prop({ type: [AttemptAnswerSchema], required: true })
  answers: AttemptAnswer[];

  @Prop({ required: true, default: 0 })
  totalScore: number;

  @Prop({ required: true, default: 0 })
  maxScore: number;

  @Prop({ required: true, default: 0 })
  percentage: number;

  @Prop({ type: Date, default: () => new Date() })
  submittedAt: Date;

  @Prop()
  gradedAt?: Date;
}

export const AttemptSchema = SchemaFactory.createForClass(Attempt);

AttemptSchema.index({ quizId: 1, studentId: 1 }, { unique: true });
