import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const RECORD_ID = /^[a-z0-9_-]{16,40}$/i;

@Injectable()
export class MongoIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !RECORD_ID.test(value)) {
      throw new BadRequestException('Invalid identifier');
    }
    return value;
  }
}
