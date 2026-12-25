import {
  Body,
  Controller,
  Get,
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
import { ClassesService } from './classes.service.js';
import { CreateClassDto } from './dto/create-class.dto.js';
import { UpdateClassDto } from './dto/update-class.dto.js';

@ApiTags('Classes')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Post()
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Create a new class (Teacher only)' })
  @ApiResponse({ status: 201, description: 'Class created' })
  @ApiResponse({ status: 409, description: 'Duplicate class code' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateClassDto) {
    return this.classesService.create(user.userId, dto);
  }

  @Get()
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'List classes owned by the authenticated teacher' })
  findTeacherClasses(@CurrentUser() user: AuthenticatedUser) {
    return this.classesService.findTeacherClasses(user.userId);
  }

  @Get('enrolled')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List classes joined by the authenticated student' })
  findStudentClasses(@CurrentUser() user: AuthenticatedUser) {
    return this.classesService.findStudentClasses(user.userId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get class details (owner teacher or enrolled student)',
  })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Class not found' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classesService.findOneForUser(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Update a class (Owner teacher only)' })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateClassDto,
  ) {
    return this.classesService.update(id, user.userId, dto);
  }

  @Get(':id/members')
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary: 'List enrolled students of a class (Owner teacher only)',
  })
  getMembers(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classesService.getMembers(id, user.userId);
  }
}
