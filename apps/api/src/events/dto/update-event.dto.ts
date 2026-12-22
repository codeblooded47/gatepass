import { PartialType } from '@nestjs/mapped-types';
import { CreateEventDto } from './event.dto.js';

export class UpdateEventDto extends PartialType(CreateEventDto) {}
