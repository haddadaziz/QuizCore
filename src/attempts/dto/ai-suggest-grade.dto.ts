import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

export class AiSuggestGradeDto {
  @ApiPropertyOptional({
    example: '665000000000000000000002',
    description:
      'Optional specific EXPLAIN questionId; if omitted, suggests for all ungraded EXPLAIN answers.',
  })
  @IsOptional()
  @IsMongoId()
  questionId?: string;
}
