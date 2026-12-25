import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class GenerateAiQuizDto {
  @ApiProperty({ example: 'Architecture NestJS et Guards JWT' })
  @IsString()
  @IsNotEmpty()
  topic: string;

  @ApiProperty({ example: 4, minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  questionCount: number;

  @ApiProperty({ enum: ['MCQ', 'EXPLAIN', 'MIXED'], example: 'MIXED' })
  @IsIn(['MCQ', 'EXPLAIN', 'MIXED'])
  questionMode: 'MCQ' | 'EXPLAIN' | 'MIXED';

  @ApiPropertyOptional({ example: 'Quiz IA - Architecture NestJS' })
  @IsOptional()
  @IsString()
  title?: string;
}
