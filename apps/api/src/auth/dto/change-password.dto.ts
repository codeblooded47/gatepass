import { IsString, Length, Matches } from 'class-validator';
import {
  STRONG_PASSWORD_MESSAGE,
  STRONG_PASSWORD_REGEX,
} from './register.dto.js';

export class ChangePasswordDto {
  @IsString()
  @Length(1, 72)
  currentPassword!: string;

  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  newPassword!: string;
}
