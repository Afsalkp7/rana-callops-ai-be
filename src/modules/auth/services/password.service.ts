
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordService {
  private readonly saltRounds: number;

  constructor(
    private readonly configService: ConfigService,
  ) {
    this.saltRounds = Number(
      this.configService.get(
        'BCRYPT_SALT_ROUNDS',
        12,
      ),
    );

    if (
      !Number.isInteger(this.saltRounds) ||
      this.saltRounds < 10 ||
      this.saltRounds > 14
    ) {
      throw new Error(
        'Invalid bcrypt salt rounds',
      );
    }
  }

  async hash(password: string): Promise<string> {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error(
        'Password exceeds bcrypt byte limit',
      );
    }

    return bcrypt.hash(
      password,
      this.saltRounds,
    );
  }

  async compare(
    password: string,
    passwordHash: string,
  ): Promise<boolean> {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return false;
    }

    return bcrypt.compare(
      password,
      passwordHash,
    );
  }
}
