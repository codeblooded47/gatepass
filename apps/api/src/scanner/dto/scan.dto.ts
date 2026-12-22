import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ScanDto {
  @IsString()
  @Transform(trim)
  @Length(4, 200)
  token!: string;

  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'gateId must be a valid identifier' })
  gateId!: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(0, 200)
  deviceInfo?: string;
}

export class RecentScansQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
