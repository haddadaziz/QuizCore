import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  McqSelectionMode,
  QuestionType,
} from '../../common/enums/domain.enums.js';

export type QuestionDocument = HydratedDocument<Question>;

@Schema({ _id: false })
export class McqOption {
  @Prop({ required: true, trim: true })
  id: string;

  @Prop({ required: true, trim: true })
  text: string;
}

export const McqOptionSchema = SchemaFactory.createForClass(McqOption);

@Schema({ timestamps: true })
export class Question {
  @Prop({ type: Types.ObjectId, ref: 'Quiz', required: true, index: true })
  quizId: Types.ObjectId;

  @Prop({ type: String, enum: QuestionType, required: true })
  type: QuestionType;

  @Prop({ required: true, trim: true })
  prompt: string;

  @Prop({ required: true, min: 0.01 })
  points: number;

  @Prop({ default: 0 })
  order: number;

  @Prop({ type: String, enum: McqSelectionMode })
  selectionMode?: McqSelectionMode;

  @Prop({ type: [McqOptionSchema], default: undefined })
  options?: McqOption[];

  @Prop({ type: [String], default: undefined })
  correctOptionIds?: string[];

  @Prop({ trim: true })
  gradingGuidelines?: string;
}

export const QuestionSchema = SchemaFactory.createForClass(Question);
