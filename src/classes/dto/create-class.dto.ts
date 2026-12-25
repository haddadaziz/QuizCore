import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class CreateClassDto {
  @ApiProperty({ example: 'NestJS Backend - Groupe A' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Cohorte Sprint 4 EdTech' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    example: 'NEST-2026-A',
    description: 'Unique class code (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{3,24}$/, {
    message: 'code must be 3-24 alphanumeric, hyphen, or underscore characters',
  })
  code?: string;
}
