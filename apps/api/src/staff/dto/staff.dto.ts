import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  STRONG_PASSWORD_MESSAGE,
  STRONG_PASSWORD_REGEX,
} from '../../auth/dto/register.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateStaffDto {
  @IsString()
  @Length(2, 80)
  @Transform(trim)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[+]?[0-9]{7,15}$/, { message: 'phone must be 7–15 digits' })
  phone?: string;

  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  password!: string;
}

export class UpdateStaffDto extends PartialType(CreateStaffDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignGateDto {
  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'eventId must be a valid identifier' })
  eventId!: string;

  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'gateId must be a valid identifier' })
  gateId!: string;
}
