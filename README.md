# QuizCore — API REST d'évaluations pédagogiques (NestJS + MongoDB)

API REST modulaire construite avec **NestJS**, **TypeScript**, **MongoDB / Mongoose**, **JWT / RBAC** et **Swagger/OpenAPI** pour gérer les classes, invitations internes, quiz mixtes (QCM & Explain), tentatives uniques et corrections.

## Architecture modulaire

- `src/auth` & `src/users` : Inscription, connexion JWT, `/auth/me`, `/auth/logout`, hachage `bcryptjs`, normalisation e-mail.
- `src/common` : `JwtAuthGuard`, `RolesGuard`, `@Roles()`, `@CurrentUser()`, `ParseObjectIdPipe`, `MongoExceptionFilter`, enums métier.
- `src/classes` : CRUD des classes formateur (code unique), liste des classes inscrites apprenant, membres.
- `src/invitations` : Invitations internes par e-mail (max 1 `PENDING` par couple classe/apprenant), acceptation/refus par le destinataire, suivi formateur.
- `src/quizzes` : Quiz `DRAFT` / `PUBLISHED` / `CLOSED`, questions `MCQ` (`SINGLE` / `MULTIPLE`) et `EXPLAIN`, verrouillage après publication, masquage des réponses pour les apprenants, génération IA optionnelle (`POST /classes/:classId/quizzes/ai-generate`).
- `src/attempts` & `src/grading` : Soumission unique et immuable, correction automatique déterministe tout-ou-rien des QCM, notation manuelle des réponses `EXPLAIN`, suggestion IA optionnelle (`POST /attempts/:id/ai-suggest`), calcul final et consultation des résultats finalisés.
- `src/ai` : Service d'assistance IA avec fallback déterministe local si `AI_API_KEY` n'est pas configuré.

## Diagrammes UML

Les diagrammes UML (Classes, Cas d'utilisation, Séquence) sont disponibles dans [docs/diagrams/quizcore-diagrams.drawio](docs/diagrams/quizcore-diagrams.drawio).

## Installation et configuration

```bash
npm install
cp .env.example .env
```

Variables d'environnement (`.env.example`) :

- `PORT` (défaut `3000`)
- `MONGODB_URI` (défaut `mongodb://localhost:27017/quizcore`)
- `JWT_SECRET` / `JWT_EXPIRES_IN`
- `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` (optionnels)

## Démarrage, Seed et Swagger

```bash
# Développement
npm run start:dev

# Seed de démonstration (2 rôles, classe, invitations, quiz mixte)
npm run seed
```

Documentation interactive Swagger/OpenAPI disponible sur :
`http://localhost:3000/api/docs`

## Tests & Qualité

```bash
# Tests unitaires
npm test

# Tests E2E (parcours complet avec mongodb-memory-server)
npm run test:e2e

# Build TypeScript
npm run build

# Lint
npm run lint
```

## Principaux endpoints

| Domaine | Méthode & Route | Rôle |
| --- | --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | Public / JWT |
| Classes | `POST /classes`, `GET /classes`, `GET /classes/enrolled`, `GET /classes/:id`, `PATCH /classes/:id`, `GET /classes/:id/members` | Teacher / Student |
| Invitations | `POST /classes/:classId/invitations`, `GET /classes/:classId/invitations`, `GET /invitations/me`, `POST /invitations/:id/accept`, `POST /invitations/:id/reject` | Teacher / Student |
| Quiz | `POST /classes/:classId/quizzes`, `POST /classes/:classId/quizzes/ai-generate`, `GET /classes/:classId/quizzes`, `GET /quizzes/:id`, `PATCH /quizzes/:id`, `POST /quizzes/:id/publish`, `POST /quizzes/:id/close` | Teacher / Student |
| Questions | `POST /quizzes/:quizId/questions`, `PATCH /quizzes/:quizId/questions/:questionId`, `DELETE /quizzes/:quizId/questions/:questionId` | Teacher |
| Tentatives | `POST /quizzes/:quizId/attempts`, `GET /quizzes/:quizId/attempts`, `GET /attempts/me/results`, `GET /attempts/:id`, `PATCH /attempts/:id/grade`, `POST /attempts/:id/ai-suggest` | Student / Teacher |
