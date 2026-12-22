import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { BookingStatus } from '@prisma/client';

export const OFFLINE_PAYMENT_MODES = [
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CARD',
  'OTHER',
] as const;
export type OfflinePaymentMode = (typeof OFFLINE_PAYMENT_MODES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimUpper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class BookingItemDto {
  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'categoryId must be a valid identifier' })
  categoryId!: string;

  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;
}

export class QuoteBookingDto {
  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'eventId must be a valid identifier' })
  eventId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BookingItemDto)
  items!: BookingItemDto[];

  @IsOptional()
  @IsString()
  @Transform(trimUpper)
  @Matches(/^[A-Z0-9_-]{1,24}$/, { message: 'Invalid promo code format' })
  promoCode?: string;

  @IsOptional()
  @IsString()
  @Transform(trimUpper)
  @Matches(/^[A-Z0-9_-]{1,24}$/, { message: 'Invalid referral code format' })
  referralCode?: string;
}

export class CreateBookingDto extends QuoteBookingDto {
  @IsString()
  @Transform(trim)
  @Length(2, 80)
  customerName!: string;

  @IsEmail()
  @Transform(trimLower)
  customerEmail!: string;

  @IsString()
  @Transform(trim)
  @Matches(/^\+?[0-9]{7,15}$/, {
    message: 'Phone number must be 7–15 digits (optional + prefix)',
  })
  customerPhone!: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(0, 500)
  notes?: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(8, 80)
  idempotencyKey?: string;
}

export class VerifyPaymentDto {
  @IsString()
  @Transform(trim)
  @Length(4, 80)
  razorpayOrderId!: string;

  @IsString()
  @Transform(trim)
  @Length(4, 80)
  razorpayPaymentId!: string;

  @IsString()
  @Transform(trim)
  @Length(16, 128)
  razorpaySignature!: string;
}

export class RefundBookingDto {
  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(0, 200)
  reason?: string;
}

export class AdminCreateBookingDto extends CreateBookingDto {
  @IsOptional()
  @IsBoolean()
  markAsPaid?: boolean;

  @IsOptional()
  @IsIn(OFFLINE_PAYMENT_MODES, { message: 'Invalid payment mode' })
  paymentMode?: OfflinePaymentMode;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(0, 120)
  paymentReference?: string;
}

export class AdminMarkPaidDto {
  @IsIn(OFFLINE_PAYMENT_MODES, { message: 'Invalid payment mode' })
  paymentMode!: OfflinePaymentMode;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(0, 120)
  paymentReference?: string;
}

export class AdminListBookingsQueryDto {
  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 80)
  search?: string;

  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{16,40}$/i, { message: 'eventId must be a valid identifier' })
  eventId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
