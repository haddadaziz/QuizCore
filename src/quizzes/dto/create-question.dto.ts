import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  McqSelectionMode,
  QuestionType,
} from '../../common/enums/domain.enums.js';

export class McqOptionDto {
  @ApiProperty({ example: 'a' })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiProperty({ example: 'ValidationPipe' })
  @IsString()
  @IsNotEmpty()
  text: string;
}

export class CreateQuestionDto {
  @ApiProperty({ enum: QuestionType, example: QuestionType.MCQ })
  @IsEnum(QuestionType)
  type: QuestionType;

  @ApiProperty({ example: 'Quel pipe NestJS valide les DTO ?' })
  @IsString()
  @IsNotEmpty()
  prompt: string;

  @ApiProperty({ example: 2, minimum: 0.01 })
  @IsNumber()
  @IsPositive()
  points: number;

  @ApiPropertyOptional({ example: 1, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({
    enum: McqSelectionMode,
    example: McqSelectionMode.SINGLE,
  })
  @IsOptional()
  @IsEnum(McqSelectionMode)
  selectionMode?: McqSelectionMode;

  @ApiPropertyOptional({ type: [McqOptionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => McqOptionDto)
  options?: McqOptionDto[];

  @ApiPropertyOptional({ type: [String], example: ['a'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  correctOptionIds?: string[];

  @ApiPropertyOptional({
    example: 'Mentionner class-validator et whitelist: true.',
  })
  @IsOptional()
  @IsString()
  gradingGuidelines?: string;
}
