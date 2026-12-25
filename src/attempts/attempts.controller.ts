import {
  Body,
  Controller,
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
import { AttemptsService } from './attempts.service.js';
import { AiSuggestGradeDto } from './dto/ai-suggest-grade.dto.js';
import { GradeAttemptDto } from './dto/grade-attempt.dto.js';
import { SubmitAttemptDto } from './dto/submit-attempt.dto.js';

@ApiTags('Attempts & Grading')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class AttemptsController {
  constructor(private readonly attemptsService: AttemptsService) {}

  @Post('quizzes/:quizId/attempts')
  @Roles(UserRole.STUDENT)
  @ApiOperation({
    summary: 'Submit a unique immutable attempt for a published quiz (Student)',
  })
  @ApiResponse({
    status: 201,
    description: 'Attempt submitted and MCQ auto-graded',
  })
  @ApiResponse({
    status: 409,
    description: 'Duplicate attempt or quiz not published',
  })
  submitAttempt(
    @Param('quizId', ParseObjectIdPipe) quizId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitAttemptDto,
  ) {
    return this.attemptsService.submitAttempt(quizId, user.userId, dto);
  }

  @Get('quizzes/:quizId/attempts')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'List all attempts for a quiz (Owner teacher)' })
  listQuizAttempts(
    @Param('quizId', ParseObjectIdPipe) quizId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.attemptsService.listQuizAttempts(quizId, user.userId);
  }

  @Get('attempts/me/results')
  @Roles(UserRole.STUDENT)
  @ApiOperation({
    summary: 'List finalized (GRADED) results for the authenticated student',
  })
  listMyFinalizedResults(@CurrentUser() user: AuthenticatedUser) {
    return this.attemptsService.listStudentFinalizedResults(user.userId);
  }

  @Get('attempts/:id')
  @ApiOperation({
    summary:
      'Get attempt details (Owner teacher, or student if attempt is GRADED)',
  })
  getAttemptDetails(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.attemptsService.getAttemptDetails(id, user);
  }

  @Patch('attempts/:id/grade')
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary:
      'Manually grade EXPLAIN answers and finalize attempt score (Teacher)',
  })
  gradeExplainAnswers(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GradeAttemptDto,
  ) {
    return this.attemptsService.gradeExplainAnswers(id, user.userId, dto);
  }

  @Post('attempts/:id/ai-suggest')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary:
      'Suggest score and comment for EXPLAIN answers via AI/simulation (requires teacher validation)',
  })
  suggestExplainGrades(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AiSuggestGradeDto,
  ) {
    return this.attemptsService.suggestExplainGrades(id, user.userId, dto);
  }
}
