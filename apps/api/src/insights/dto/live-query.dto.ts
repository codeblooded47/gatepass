import { IsOptional, IsString, Matches } from 'class-validator';

const RECORD_ID_REGEX = /^[a-z0-9_-]{16,40}$/i;

export class LiveQueryDto {
  @IsOptional()
  @IsString()
  @Matches(RECORD_ID_REGEX, { message: 'eventId must be a valid identifier' })
  eventId?: string;
}
