import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateQuizDto {
  @ApiProperty({ example: 'Évaluation NestJS & MongoDB' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({
    example: 'Quiz mixte QCM et questions ouvertes sur NestJS.',
  })
  @IsOptional()
  @IsString()
  description?: string;
}
