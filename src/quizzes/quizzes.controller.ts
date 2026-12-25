import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/domain.enums.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreateQuestionDto } from './dto/create-question.dto.js';
import { CreateQuizDto } from './dto/create-quiz.dto.js';
import { GenerateAiQuizDto } from './dto/generate-ai-quiz.dto.js';
import { UpdateQuestionDto } from './dto/update-question.dto.js';
import { UpdateQuizDto } from './dto/update-quiz.dto.js';
import { QuizzesService } from './quizzes.service.js';

@ApiTags('Quizzes & Questions')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class QuizzesController {
  constructor(private readonly quizzesService: QuizzesService) {}

  @Post('classes/:classId/quizzes')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Create a draft quiz in a class (Teacher)' })
  createQuiz(
    @Param('classId', ParseObjectIdPipe) classId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuizDto,
  ) {
    return this.quizzesService.createQuiz(classId, user.userId, dto);
  }

  @Post('classes/:classId/quizzes/ai-generate')
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary: 'Generate a draft quiz using AI or local simulation (Teacher)',
  })
  generateAiDraft(
    @Param('classId', ParseObjectIdPipe) classId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GenerateAiQuizDto,
  ) {
    return this.quizzesService.generateAiDraft(classId, user.userId, dto);
  }

  @Get('classes/:classId/quizzes')
  @ApiOperation({
    summary:
      'List quizzes of a class (all for owner teacher, published-only for enrolled students)',
  })
  listClassQuizzes(
    @Param('classId', ParseObjectIdPipe) classId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.listClassQuizzes(classId, user);
  }

  @Get('quizzes/:id')
  @ApiOperation({
    summary: 'Get quiz and questions (correct answers stripped for students)',
  })
  getQuizDetails(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.getQuizDetails(id, user);
  }

  @Patch('quizzes/:id')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Update a DRAFT quiz (Teacher)' })
  updateQuiz(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateQuizDto,
  ) {
    return this.quizzesService.updateQuiz(id, user.userId, dto);
  }

  @Post('quizzes/:quizId/questions')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Add a question to a DRAFT quiz (Teacher)' })
  addQuestion(
    @Param('quizId', ParseObjectIdPipe) quizId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuestionDto,
  ) {
    return this.quizzesService.addQuestion(quizId, user.userId, dto);
  }

  @Patch('quizzes/:quizId/questions/:questionId')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Update a question in a DRAFT quiz (Teacher)' })
  updateQuestion(
    @Param('quizId', ParseObjectIdPipe) quizId: string,
    @Param('questionId', ParseObjectIdPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateQuestionDto,
  ) {
    return this.quizzesService.updateQuestion(
      quizId,
      questionId,
      user.userId,
      dto,
    );
  }

  @Delete('quizzes/:quizId/questions/:questionId')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Remove a question from a DRAFT quiz (Teacher)' })
  deleteQuestion(
    @Param('quizId', ParseObjectIdPipe) quizId: string,
    @Param('questionId', ParseObjectIdPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.deleteQuestion(quizId, questionId, user.userId);
  }

  @Post('quizzes/:id/publish')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary: 'Publish a DRAFT quiz (>= 1 question required, freezes content)',
  })
  @ApiResponse({ status: 200, description: 'Quiz published' })
  @ApiResponse({ status: 400, description: 'No questions in quiz' })
  publishQuiz(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.publishQuiz(id, user.userId);
  }

  @Post('quizzes/:id/close')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Close a PUBLISHED quiz (blocks new attempts)' })
  closeQuiz(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.closeQuiz(id, user.userId);
  }
}
