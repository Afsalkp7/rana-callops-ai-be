
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

import { Model, Types } from 'mongoose';

import { User } from './schemas/user.schema.js';

import type {
  UserDocument,
} from './schemas/user.schema.js';

import {
  UserStatus,
} from './enums/user-status.enum.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async findByEmailWithPassword(
    email: string,
  ): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        email: email.trim().toLowerCase(),
        deletedAt: null,
      })
      .select('+passwordHash')
      .exec();
  }

  async findActiveById(
    id: string,
  ): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    return this.userModel
      .findOne({
        _id: id,
        status: UserStatus.ACTIVE,
        deletedAt: null,
      })
      .exec();
  }

  async updateLastLogin(
    userId: string,
  ): Promise<void> {
    await this.userModel.updateOne(
      { _id: userId },
      {
        $set: {
          lastLoginAt: new Date(),
        },
      },
    ).exec();
  }
}
