import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ClassesService } from '../classes/classes.service.js';
import { InvitationStatus, UserRole } from '../common/enums/domain.enums.js';
import { UsersService } from '../users/users.service.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { Invitation, InvitationDocument } from './schemas/invitation.schema.js';

@Injectable()
export class InvitationsService {
  constructor(
    @InjectModel(Invitation.name)
    private readonly invitationModel: Model<InvitationDocument>,
    private readonly classesService: ClassesService,
    private readonly usersService: UsersService,
  ) {}

  async inviteStudent(
    classId: string,
    teacherId: string,
    dto: CreateInvitationDto,
  ): Promise<InvitationDocument> {
    const classDoc = await this.classesService.assertTeacherOwnsClass(
      classId,
      teacherId,
    );

    const student = await this.usersService.findByEmail(dto.studentEmail);
    if (!student) {
      throw new NotFoundException('Student account not found for this email');
    }
    if (student.role !== UserRole.STUDENT) {
      throw new BadRequestException(
        'Only users with the STUDENT role can be invited to a class',
      );
    }

    const studentIdStr = student._id.toString();
    const alreadyEnrolled = classDoc.studentIds.some(
      (id) => id.toString() === studentIdStr,
    );
    if (alreadyEnrolled) {
      throw new ConflictException('Student is already enrolled in this class');
    }

    const existingPending = await this.invitationModel
      .findOne({
        classId: new Types.ObjectId(classId),
        studentId: student._id,
        status: InvitationStatus.PENDING,
      })
      .exec();
    if (existingPending) {
      throw new ConflictException(
        'A pending invitation already exists for this student in this class',
      );
    }

    return this.invitationModel.create({
      classId: new Types.ObjectId(classId),
      teacherId: new Types.ObjectId(teacherId),
      studentId: student._id,
      status: InvitationStatus.PENDING,
    });
  }

  async listClassInvitations(
    classId: string,
    teacherId: string,
  ): Promise<InvitationDocument[]> {
    await this.classesService.assertTeacherOwnsClass(classId, teacherId);
    return this.invitationModel
      .find({ classId: new Types.ObjectId(classId) })
      .populate('studentId', 'name email role')
      .sort({ createdAt: -1 })
      .exec();
  }

  async listStudentInvitations(
    studentId: string,
  ): Promise<InvitationDocument[]> {
    return this.invitationModel
      .find({ studentId: new Types.ObjectId(studentId) })
      .populate('classId', 'name code description')
      .populate('teacherId', 'name email')
      .sort({ createdAt: -1 })
      .exec();
  }

  async acceptInvitation(
    invitationId: string,
    studentId: string,
  ): Promise<InvitationDocument> {
    return this.respond(invitationId, studentId, true);
  }

  async rejectInvitation(
    invitationId: string,
    studentId: string,
  ): Promise<InvitationDocument> {
    return this.respond(invitationId, studentId, false);
  }

  private async respond(
    invitationId: string,
    studentId: string,
    accept: boolean,
  ): Promise<InvitationDocument> {
    const invitation = await this.invitationModel.findById(invitationId).exec();
    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.studentId.toString() !== studentId) {
      throw new ForbiddenException(
        'Only the invited student can respond to this invitation',
      );
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ConflictException(
        `Invitation has already been ${invitation.status.toLowerCase()}`,
      );
    }

    invitation.status = accept
      ? InvitationStatus.ACCEPTED
      : InvitationStatus.REJECTED;
    invitation.respondedAt = new Date();
    const saved = await invitation.save();

    if (accept) {
      await this.classesService.addStudentToClass(
        invitation.classId.toString(),
        studentId,
      );
    }

    return saved;
  }
}
