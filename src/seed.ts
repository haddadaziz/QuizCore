import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { AppModule } from './app.module.js';
import { Class, ClassDocument } from './classes/schemas/class.schema.js';
import {
  InvitationStatus,
  McqSelectionMode,
  QuestionType,
  QuizStatus,
  UserRole,
} from './common/enums/domain.enums.js';
import {
  Invitation,
  InvitationDocument,
} from './invitations/schemas/invitation.schema.js';
import {
  Question,
  QuestionDocument,
} from './quizzes/schemas/question.schema.js';
import { Quiz, QuizDocument } from './quizzes/schemas/quiz.schema.js';
import { User, UserDocument } from './users/schemas/user.schema.js';

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule);

  const userModel = app.get<Model<UserDocument>>(getModelToken(User.name));
  const classModel = app.get<Model<ClassDocument>>(getModelToken(Class.name));
  const invitationModel = app.get<Model<InvitationDocument>>(
    getModelToken(Invitation.name),
  );
  const quizModel = app.get<Model<QuizDocument>>(getModelToken(Quiz.name));
  const questionModel = app.get<Model<QuestionDocument>>(
    getModelToken(Question.name),
  );

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const teacher = await userModel.findOneAndUpdate(
    { email: 'teacher@quizcore.local' },
    {
      $setOnInsert: {
        name: 'Aziz Formateur',
        email: 'teacher@quizcore.local',
        passwordHash,
        role: UserRole.TEACHER,
      },
    },
    { upsert: true, new: true },
  );

  const student1 = await userModel.findOneAndUpdate(
    { email: 'student1@quizcore.local' },
    {
      $setOnInsert: {
        name: 'Salma Apprenante',
        email: 'student1@quizcore.local',
        passwordHash,
        role: UserRole.STUDENT,
      },
    },
    { upsert: true, new: true },
  );

  const student2 = await userModel.findOneAndUpdate(
    { email: 'student2@quizcore.local' },
    {
      $setOnInsert: {
        name: 'Yassine Apprenant',
        email: 'student2@quizcore.local',
        passwordHash,
        role: UserRole.STUDENT,
      },
    },
    { upsert: true, new: true },
  );

  const classDoc = await classModel.findOneAndUpdate(
    { code: 'NEST-S4' },
    {
      $setOnInsert: {
        name: 'NestJS & MongoDB - Sprint 4',
        description: 'Classe de démonstration QuizCore',
        code: 'NEST-S4',
        teacherId: teacher._id,
        studentIds: [student1._id],
      },
    },
    { upsert: true, new: true },
  );

  const existingInv1 = await invitationModel.findOne({
    classId: classDoc._id,
    studentId: student1._id,
  });
  if (!existingInv1) {
    await invitationModel.create({
      classId: classDoc._id,
      teacherId: teacher._id,
      studentId: student1._id,
      status: InvitationStatus.ACCEPTED,
      respondedAt: new Date(),
    });
  }

  const existingInv2 = await invitationModel.findOne({
    classId: classDoc._id,
    studentId: student2._id,
    status: InvitationStatus.PENDING,
  });
  if (!existingInv2) {
    await invitationModel.create({
      classId: classDoc._id,
      teacherId: teacher._id,
      studentId: student2._id,
      status: InvitationStatus.PENDING,
    });
  }

  let quiz = await quizModel.findOne({
    classId: classDoc._id,
    title: 'Évaluation Mixte NestJS & Mongoose',
  });
  if (!quiz) {
    quiz = await quizModel.create({
      title: 'Évaluation Mixte NestJS & Mongoose',
      description: 'Quiz de démonstration combinant QCM et question Explain.',
      classId: classDoc._id,
      teacherId: teacher._id,
      status: QuizStatus.PUBLISHED,
      publishedAt: new Date(),
    });

    await questionModel.create([
      {
        quizId: quiz._id,
        type: QuestionType.MCQ,
        prompt: 'Quel décorateur protège une route par rôle dans QuizCore ?',
        points: 2,
        order: 1,
        selectionMode: McqSelectionMode.SINGLE,
        options: [
          { id: 'a', text: '@Roles()' },
          { id: 'b', text: '@Public()' },
          { id: 'c', text: '@InjectModel()' },
        ],
        correctOptionIds: ['a'],
      },
      {
        quizId: quiz._id,
        type: QuestionType.MCQ,
        prompt: 'Quelles options de ValidationPipe sont activées globalement ?',
        points: 3,
        order: 2,
        selectionMode: McqSelectionMode.MULTIPLE,
        options: [
          { id: 'a', text: 'whitelist: true' },
          { id: 'b', text: 'forbidNonWhitelisted: true' },
          { id: 'c', text: 'disableErrorMessages: true' },
        ],
        correctOptionIds: ['a', 'b'],
      },
      {
        quizId: quiz._id,
        type: QuestionType.EXPLAIN,
        prompt:
          'Expliquez pourquoi les bonnes réponses ne doivent jamais être renvoyées à l’apprenant avant soumission.',
        points: 5,
        order: 3,
        gradingGuidelines:
          'Attendre la notion d’intégrité de l’évaluation et de prévention de triche côté client.',
      },
    ]);
  }

  console.log('Seed completed successfully:');
  console.log(`- Teacher: teacher@quizcore.local / Password123!`);
  console.log(`- Student 1 (enrolled): student1@quizcore.local / Password123!`);
  console.log(
    `- Student 2 (pending invite): student2@quizcore.local / Password123!`,
  );
  console.log(`- Class: ${classDoc.name} (${classDoc.code})`);
  console.log(`- Quiz: ${quiz.title} (${quiz.status})`);

  await app.close();
}

await seed();
