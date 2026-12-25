import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationsService } from './invitations.service.js';

@ApiTags('Invitations')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Post('classes/:classId/invitations')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Invite an existing student by email to a class' })
  @ApiResponse({ status: 201, description: 'Invitation created (PENDING)' })
  @ApiResponse({ status: 404, description: 'Class or student not found' })
  @ApiResponse({ status: 409, description: 'Already enrolled or pending' })
  inviteStudent(
    @Param('classId', ParseObjectIdPipe) classId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.invitationsService.inviteStudent(classId, user.userId, dto);
  }

  @Get('classes/:classId/invitations')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'List invitations sent for a class (Teacher)' })
  listClassInvitations(
    @Param('classId', ParseObjectIdPipe) classId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.invitationsService.listClassInvitations(classId, user.userId);
  }

  @Get('invitations/me')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List invitations received by the student' })
  listMyInvitations(@CurrentUser() user: AuthenticatedUser) {
    return this.invitationsService.listStudentInvitations(user.userId);
  }

  @Post('invitations/:id/accept')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Accept a pending class invitation (Student)' })
  accept(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.invitationsService.acceptInvitation(id, user.userId);
  }

  @Post('invitations/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Reject a pending class invitation (Student)' })
  reject(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.invitationsService.rejectInvitation(id, user.userId);
  }
}
