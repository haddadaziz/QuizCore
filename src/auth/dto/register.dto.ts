import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  MinLength,
} from 'class-validator';
import { UserRole } from '../../common/enums/domain.enums.js';

export class RegisterDto {
  @ApiProperty({ example: 'Aziz Haddad' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'aziz.teacher@quizcore.local' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Secret123!', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({ enum: UserRole, example: UserRole.TEACHER })
  @IsEnum(UserRole)
  role: UserRole;
}
