import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class ExplainGradeItemDto {
  @ApiProperty({ example: '665000000000000000000002' })
  @IsMongoId()
  questionId: string;

  @ApiProperty({ example: 3.5, minimum: 0 })
  @IsNumber()
  @Min(0)
  earnedPoints: number;

  @ApiPropertyOptional({ example: 'Bonne explication, exemple clair.' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class GradeAttemptDto {
  @ApiProperty({ type: [ExplainGradeItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ExplainGradeItemDto)
  grades: ExplainGradeItemDto[];
}
