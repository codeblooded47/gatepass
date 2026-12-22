import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { DiscountType } from '@prisma/client';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreatePromoCodeDto {
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9_-]{3,24}$/, {
    message: 'code must be 3–24 characters (letters, numbers, - or _)',
  })
  code!: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  @Transform(trim)
  description?: string;

  @IsEnum(DiscountType)
  discountType!: DiscountType;

  /** Percent (1–100) or fixed amount in paise, depending on discountType. */
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  discountValue!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  maxDiscountPaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minOrderPaise?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxUses?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxUsesPerCustomer?: number;

  @IsOptional()
  @IsISO8601({ strict: true })
  validFrom?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  validUntil?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'eventId must be a valid identifier' })
  eventId?: string;
}

export class UpdatePromoCodeDto extends PartialType(CreatePromoCodeDto) {}
