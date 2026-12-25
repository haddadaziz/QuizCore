import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { QuizStatus } from '../../common/enums/domain.enums.js';

export type QuizDocument = HydratedDocument<Quiz>;

@Schema({ timestamps: true })
export class Quiz {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: 'Class', required: true, index: true })
  classId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  teacherId: Types.ObjectId;

  @Prop({
    type: String,
    enum: QuizStatus,
    default: QuizStatus.DRAFT,
    index: true,
  })
  status: QuizStatus;

  @Prop()
  publishedAt?: Date;

  @Prop()
  closedAt?: Date;
}

export const QuizSchema = SchemaFactory.createForClass(Quiz);
