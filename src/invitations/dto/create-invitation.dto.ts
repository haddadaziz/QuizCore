import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class CreateInvitationDto {
  @ApiProperty({ example: 'salma.student@quizcore.local' })
  @IsEmail()
  studentEmail: string;
}
