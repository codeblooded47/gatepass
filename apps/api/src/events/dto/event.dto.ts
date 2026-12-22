import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ArtistDto {
  @IsString()
  @Length(1, 120)
  @Transform(trim)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  @Transform(trim)
  role?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['https', 'http'] })
  @MaxLength(500)
  imageUrl?: string;
}

export class CreateEventDto {
  @IsString()
  @Length(3, 120)
  @Transform(trim)
  title!: string;

  @IsOptional()
  @IsString()
  @Length(0, 160)
  @Transform(trim)
  tagline?: string;

  @IsString()
  @Length(10, 5000)
  description!: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  @Transform(trim)
  category?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ArtistDto)
  artists?: ArtistDto[];

  @IsString()
  @Length(2, 120)
  @Transform(trim)
  venueName!: string;

  @IsString()
  @Length(3, 240)
  @Transform(trim)
  venueAddress!: string;

  @IsString()
  @Length(2, 80)
  @Transform(trim)
  city!: string;

  @IsISO8601({ strict: true })
  startsAt!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endsAt?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  doorsOpenAt?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['https', 'http'] })
  @MaxLength(500)
  bannerUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUrl(
    { require_protocol: true, protocols: ['https', 'http'] },
    { each: true },
  )
  gallery?: string[];

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}
