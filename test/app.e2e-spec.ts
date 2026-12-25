import { existsSync } from 'node:fs';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  AttemptStatus,
  InvitationStatus,
  McqSelectionMode,
  QuestionType,
  QuizStatus,
  UserRole,
} from '../src/common/enums/domain.enums.js';

describe('QuizCore E2E - Full Pedagogical Flow', () => {
  let app: INestApplication;
  let mongod: MongoMemoryServer;

  let teacherToken: string;
  let student1Token: string;
  let student2Token: string;
  let classId: string;
  let invitation1Id: string;
  let invitation2Id: string;
  let quizId: string;
  let mcqSingleId: string;
  let mcqMultiId: string;
  let explainId: string;
  let attemptId: string;

  beforeAll(async () => {
    const localMongod =
      'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
    mongod = await MongoMemoryServer.create(
      existsSync(localMongod)
        ? { binary: { systemBinary: localMongod } }
        : undefined,
    );
    process.env.MONGODB_URI = mongod.getUri();
    process.env.JWT_SECRET = 'test-jwt-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, false);
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (mongod) {
      await mongod.stop();
    }
  });

  it('registers teacher and students, checks /auth/me and duplicate email (409)', async () => {
    const tRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Prof Aziz',
        email: 'PROF@QUIZCORE.LOCAL',
        password: 'Password123!',
        role: UserRole.TEACHER,
      })
      .expect(201);
    teacherToken = tRes.body.accessToken;
    expect(tRes.body.user.email).toBe('prof@quizcore.local');

    // Duplicate normalized email -> 409
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Prof Dup',
        email: 'prof@quizcore.local',
        password: 'Password123!',
        role: UserRole.TEACHER,
      })
      .expect(409);

    const s1Res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Salma',
        email: 'salma@quizcore.local',
        password: 'Password123!',
        role: UserRole.STUDENT,
      })
      .expect(201);
    student1Token = s1Res.body.accessToken;

    const s2Res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Yassine',
        email: 'yassine@quizcore.local',
        password: 'Password123!',
        role: UserRole.STUDENT,
      })
      .expect(201);
    student2Token = s2Res.body.accessToken;

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(meRes.body.role).toBe(UserRole.TEACHER);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
  });

  it('creates a class, enforces RBAC, and handles invitations (accept & reject)', async () => {
    // Student cannot create class
    await request(app.getHttpServer())
      .post('/classes')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ name: 'Unauthorized Class' })
      .expect(403);

    const classRes = await request(app.getHttpServer())
      .post('/classes')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        name: 'NestJS Sprint 4',
        description: 'Backend API',
        code: 'NEST-S4',
      })
      .expect(201);
    classId = classRes.body._id;

    // Invite Student 1 and Student 2
    const inv1Res = await request(app.getHttpServer())
      .post(`/classes/${classId}/invitations`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ studentEmail: 'salma@quizcore.local' })
      .expect(201);
    invitation1Id = inv1Res.body._id;
    expect(inv1Res.body.status).toBe(InvitationStatus.PENDING);

    // Duplicate PENDING invitation -> 409
    await request(app.getHttpServer())
      .post(`/classes/${classId}/invitations`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ studentEmail: 'salma@quizcore.local' })
      .expect(409);

    const inv2Res = await request(app.getHttpServer())
      .post(`/classes/${classId}/invitations`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ studentEmail: 'yassine@quizcore.local' })
      .expect(201);
    invitation2Id = inv2Res.body._id;

    // Student 2 cannot accept Student 1's invitation -> 403
    await request(app.getHttpServer())
      .post(`/invitations/${invitation1Id}/accept`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);

    // Student 1 accepts -> enrolled
    const accRes = await request(app.getHttpServer())
      .post(`/invitations/${invitation1Id}/accept`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(accRes.body.status).toBe(InvitationStatus.ACCEPTED);

    // Student 2 rejects -> not enrolled
    const rejRes = await request(app.getHttpServer())
      .post(`/invitations/${invitation2Id}/reject`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(200);
    expect(rejRes.body.status).toBe(InvitationStatus.REJECTED);

    const membersRes = await request(app.getHttpServer())
      .get(`/classes/${classId}/members`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(membersRes.body.members).toHaveLength(1);
    expect(membersRes.body.members[0].email).toBe('salma@quizcore.local');
  });

  it('creates draft quiz, validates questions, publishes, freezes content, and strips answers for students', async () => {
    const qzRes = await request(app.getHttpServer())
      .post(`/classes/${classId}/quizzes`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: 'Quiz Mixte NestJS' })
      .expect(201);
    quizId = qzRes.body._id;
    expect(qzRes.body.status).toBe(QuizStatus.DRAFT);

    // Cannot publish empty quiz -> 400
    await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(400);

    const q1 = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        type: QuestionType.MCQ,
        prompt: 'Single choice Q',
        points: 2,
        selectionMode: McqSelectionMode.SINGLE,
        options: [
          { id: 'a', text: 'Correct' },
          { id: 'b', text: 'Wrong' },
        ],
        correctOptionIds: ['a'],
      })
      .expect(201);
    mcqSingleId = q1.body._id;

    const q2 = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        type: QuestionType.MCQ,
        prompt: 'Multi choice Q',
        points: 3,
        selectionMode: McqSelectionMode.MULTIPLE,
        options: [
          { id: 'a', text: 'Opt 1' },
          { id: 'b', text: 'Opt 2' },
          { id: 'c', text: 'Opt 3' },
        ],
        correctOptionIds: ['a', 'b'],
      })
      .expect(201);
    mcqMultiId = q2.body._id;

    const q3 = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        type: QuestionType.EXPLAIN,
        prompt: 'Explain NestJS Guards',
        points: 5,
        gradingGuidelines: 'Must mention CanActivate',
      })
      .expect(201);
    explainId = q3.body._id;

    const pubRes = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(pubRes.body.status).toBe(QuizStatus.PUBLISHED);

    // Frozen after publication -> 409
    await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        type: QuestionType.EXPLAIN,
        prompt: 'Late question',
        points: 1,
      })
      .expect(409);

    // Non-enrolled Student 2 -> 403
    await request(app.getHttpServer())
      .get(`/quizzes/${quizId}`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);

    // Enrolled Student 1 gets quiz without correctOptionIds or gradingGuidelines
    const studentView = await request(app.getHttpServer())
      .get(`/quizzes/${quizId}`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(studentView.body.questions).toHaveLength(3);
    for (const q of studentView.body.questions) {
      expect(q.correctOptionIds).toBeUndefined();
      expect(q.gradingGuidelines).toBeUndefined();
    }
  });

  it('submits unique attempt, auto-grades MCQ, blocks unfinalized student view, grades Explain, and closes quiz', async () => {
    // Student 1 submits: Q1 right (2/2), Q2 partial (0/3), Q3 explain (pending)
    const subRes = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/attempts`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        answers: [
          { questionId: mcqSingleId, selectedOptionIds: ['a'] },
          { questionId: mcqMultiId, selectedOptionIds: ['a'] },
          {
            questionId: explainId,
            textAnswer:
              'Guards implement CanActivate and run before route handlers.',
          },
        ],
      })
      .expect(201);
    attemptId = subRes.body._id;
    expect(subRes.body.status).toBe(AttemptStatus.PENDING_GRADING);
    expect(subRes.body.totalScore).toBe(2);
    expect(subRes.body.maxScore).toBe(10);

    // Duplicate attempt -> 409
    await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/attempts`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        answers: [
          { questionId: mcqSingleId, selectedOptionIds: ['a'] },
          { questionId: mcqMultiId, selectedOptionIds: ['a', 'b'] },
          { questionId: explainId, textAnswer: 'Retry' },
        ],
      })
      .expect(409);

    // Student cannot view unfinalized result -> 403
    await request(app.getHttpServer())
      .get(`/attempts/${attemptId}`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(403);

    // Teacher requests AI suggestion (stays PENDING_GRADING)
    const aiRes = await request(app.getHttpServer())
      .post(`/attempts/${attemptId}/ai-suggest`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({})
      .expect(200);
    expect(aiRes.body.suggestions).toHaveLength(1);

    // Teacher grades Explain (4 / 5) -> GRADED, totalScore = 6 / 10 (60%)
    const gradeRes = await request(app.getHttpServer())
      .patch(`/attempts/${attemptId}/grade`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        grades: [
          {
            questionId: explainId,
            earnedPoints: 4,
            comment: 'Très bien expliqué.',
          },
        ],
      })
      .expect(200);
    expect(gradeRes.body.status).toBe(AttemptStatus.GRADED);
    expect(gradeRes.body.totalScore).toBe(6);
    expect(gradeRes.body.percentage).toBe(60);

    // Student can now view finalized result
    const myResults = await request(app.getHttpServer())
      .get('/attempts/me/results')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(myResults.body).toHaveLength(1);
    expect(myResults.body[0].totalScore).toBe(6);

    // Teacher closes quiz
    const closeRes = await request(app.getHttpServer())
      .post(`/quizzes/${quizId}/close`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(closeRes.body.status).toBe(QuizStatus.CLOSED);

    // AI draft generation endpoint
    const aiDraftRes = await request(app.getHttpServer())
      .post(`/classes/${classId}/quizzes/ai-generate`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        topic: 'MongoDB Indexing',
        questionCount: 2,
        questionMode: 'MIXED',
      })
      .expect(201);
    expect(aiDraftRes.body.quiz.status).toBe(QuizStatus.DRAFT);
    expect(aiDraftRes.body.questions).toHaveLength(2);
  });
});
