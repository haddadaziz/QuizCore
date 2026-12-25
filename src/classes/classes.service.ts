import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'node:crypto';
import { Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../common/enums/domain.enums.js';
import { CreateClassDto } from './dto/create-class.dto.js';
import { UpdateClassDto } from './dto/update-class.dto.js';
import { Class, ClassDocument } from './schemas/class.schema.js';

@Injectable()
export class ClassesService {
  constructor(
    @InjectModel(Class.name) private readonly classModel: Model<ClassDocument>,
  ) {}

  async create(teacherId: string, dto: CreateClassDto): Promise<ClassDocument> {
    const code = (dto.code ?? `CLS-${randomBytes(3).toString('hex')}`)
      .trim()
      .toUpperCase();

    const existing = await this.classModel.findOne({ code }).exec();
    if (existing) {
      throw new ConflictException(`Class code "${code}" is already in use`);
    }

    return this.classModel.create({
      name: dto.name.trim(),
      description: dto.description?.trim(),
      code,
      teacherId: new Types.ObjectId(teacherId),
      studentIds: [],
    });
  }

  async findTeacherClasses(teacherId: string): Promise<ClassDocument[]> {
    return this.classModel
      .find({ teacherId: new Types.ObjectId(teacherId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findStudentClasses(studentId: string): Promise<ClassDocument[]> {
    return this.classModel
      .find({ studentIds: new Types.ObjectId(studentId) })
      .populate('teacherId', 'name email role')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOneForUser(
    classId: string,
    user: AuthenticatedUser,
  ): Promise<ClassDocument> {
    const classDoc = await this.classModel.findById(classId).exec();
    if (!classDoc) {
      throw new NotFoundException('Class not found');
    }

    if (user.role === UserRole.TEACHER) {
      if (classDoc.teacherId.toString() !== user.userId) {
        throw new ForbiddenException('You do not own this class');
      }
      return classDoc;
    }

    const isMember = classDoc.studentIds.some(
      (id) => id.toString() === user.userId,
    );
    if (!isMember) {
      throw new ForbiddenException('You are not enrolled in this class');
    }
    return classDoc;
  }

  async update(
    classId: string,
    teacherId: string,
    dto: UpdateClassDto,
  ): Promise<ClassDocument> {
    const classDoc = await this.assertTeacherOwnsClass(classId, teacherId);

    if (dto.code !== undefined) {
      const normalizedCode = dto.code.trim().toUpperCase();
      if (normalizedCode !== classDoc.code) {
        const duplicate = await this.classModel
          .findOne({ code: normalizedCode, _id: { $ne: classDoc._id } })
          .exec();
        if (duplicate) {
          throw new ConflictException(
            `Class code "${normalizedCode}" is already in use`,
          );
        }
        classDoc.code = normalizedCode;
      }
    }

    if (dto.name !== undefined) {
      classDoc.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      classDoc.description = dto.description.trim();
    }

    return classDoc.save();
  }

  async getMembers(classId: string, teacherId: string) {
    await this.assertTeacherOwnsClass(classId, teacherId);
    const populated = await this.classModel
      .findById(classId)
      .populate('studentIds', 'name email role')
      .exec();

    return {
      classId: populated!._id.toString(),
      name: populated!.name,
      code: populated!.code,
      members: populated!.studentIds,
    };
  }

  async assertTeacherOwnsClass(
    classId: string,
    teacherId: string,
  ): Promise<ClassDocument> {
    const classDoc = await this.classModel.findById(classId).exec();
    if (!classDoc) {
      throw new NotFoundException('Class not found');
    }
    if (classDoc.teacherId.toString() !== teacherId) {
      throw new ForbiddenException('You do not own this class');
    }
    return classDoc;
  }

  async assertStudentMember(
    classId: string,
    studentId: string,
  ): Promise<ClassDocument> {
    const classDoc = await this.classModel.findById(classId).exec();
    if (!classDoc) {
      throw new NotFoundException('Class not found');
    }
    const isMember = classDoc.studentIds.some(
      (id) => id.toString() === studentId,
    );
    if (!isMember) {
      throw new ForbiddenException('You are not enrolled in this class');
    }
    return classDoc;
  }

  async addStudentToClass(classId: string, studentId: string): Promise<void> {
    await this.classModel
      .updateOne(
        { _id: new Types.ObjectId(classId) },
        { $addToSet: { studentIds: new Types.ObjectId(studentId) } },
      )
      .exec();
  }
}
