export enum UserRole {
  TEACHER = 'TEACHER',
  STUDENT = 'STUDENT',
}

export enum InvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}

export enum QuizStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  CLOSED = 'CLOSED',
}

export enum QuestionType {
  MCQ = 'MCQ',
  EXPLAIN = 'EXPLAIN',
}

export enum McqSelectionMode {
  SINGLE = 'SINGLE',
  MULTIPLE = 'MULTIPLE',
}

export enum AttemptStatus {
  SUBMITTED = 'SUBMITTED',
  PENDING_GRADING = 'PENDING_GRADING',
  GRADED = 'GRADED',
}
