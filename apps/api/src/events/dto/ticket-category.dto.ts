import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTicketCategoryDto {
  @IsString()
  @Length(2, 60)
  @Transform(trim)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  @Transform(trim)
  description?: string;

  /** Price per unit in paise (INR). */
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pricePaise!: number;

  /** Number of attendees admitted per unit (e.g. Couple = 2, Group = 5). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  admitCount?: number;

  /** Maximum number of units that can ever be sold. */
  @IsInt()
  @Min(1)
  @Max(200_000)
  capacity!: number;

  /** Booking limit: max units of this category per booking. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  maxPerBooking?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class UpdateTicketCategoryDto extends PartialType(
  CreateTicketCategoryDto,
) {}
