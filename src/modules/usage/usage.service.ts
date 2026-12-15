
import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';

import { Types } from 'mongoose';
import type { Model } from 'mongoose';

import { Usage } from './schemas/usage.schema.js';

import type {
  UsageQueryDto,
} from './dto/usage-query.dto.js';

@Injectable()
export class UsageService {
  constructor(
    @InjectModel(Usage.name)
    private readonly usageModel: Model<Usage>,
  ) {}

  private getDateRange(dto: UsageQueryDto) {
    const now = new Date();

    const today = now.toISOString().slice(0, 10);

    const monthStart =
      today.slice(0, 7) + '-01';

    const fromDate = dto.fromDate ?? monthStart;
    const toDate = dto.toDate ?? today;

    if (fromDate > toDate) {
      throw new BadRequestException(
        'Invalid date range',
      );
    }

    const days =
      (new Date(toDate).getTime() -
        new Date(fromDate).getTime()) /
      86400000;

    if (days > 365) {
      throw new BadRequestException(
        'Date range cannot exceed 366 days',
      );
    }

    return { fromDate, toDate };
  }

  async getSummary(
    workspaceId: string,
    dto: UsageQueryDto,
  ) {
    const { fromDate, toDate } =
      this.getDateRange(dto);

    const [result] =
      await this.usageModel.aggregate([
        {
          $match: {
            workspaceId:
              new Types.ObjectId(workspaceId),
            date: {
              $gte: fromDate,
              $lte: toDate,
            },
          },
        },
        {
          $group: {
            _id: null,
            totalCalls: {
              $sum: '$totalCalls',
            },
            totalDurationSeconds: {
              $sum: '$totalDurationSeconds',
            },
            inboundCalls: {
              $sum: '$inboundCalls',
            },
            outboundCalls: {
              $sum: '$outboundCalls',
            },
          },
        },
      ]);

    const totalCalls = result?.totalCalls ?? 0;

    const totalDurationSeconds =
      result?.totalDurationSeconds ?? 0;

    return {
      message: 'Usage summary retrieved',
      data: {
        workspaceId,
        fromDate,
        toDate,
        timezone: 'UTC',
        totalCalls,
        totalDurationSeconds,

        totalDurationMinutes: Number(
          (totalDurationSeconds / 60).toFixed(2),
        ),

        inboundCalls:
          result?.inboundCalls ?? 0,

        outboundCalls:
          result?.outboundCalls ?? 0,

        averageDurationSeconds: totalCalls
          ? Number(
              (
                totalDurationSeconds / totalCalls
              ).toFixed(2),
            )
          : 0,
      },
    };
  }

  async getHistory(
    workspaceId: string,
    dto: UsageQueryDto,
  ) {
    const { fromDate, toDate } =
      this.getDateRange(dto);

    const records =
      await this.usageModel.find({
        workspaceId:
          new Types.ObjectId(workspaceId),

        date: {
          $gte: fromDate,
          $lte: toDate,
        },
      })
      .sort({ date: 1 })
      .lean()
      .exec();

    const recordsByDate = new Map(
      records.map((record) => [
        record.date,
        record,
      ]),
    );

    const history = [];

    const current = new Date(fromDate);
    const end = new Date(toDate);

    while (current <= end) {
      const date =
        current.toISOString().slice(0, 10);

      const record = recordsByDate.get(date);

      const duration =
        record?.totalDurationSeconds ?? 0;

      history.push({
        date,
        totalCalls: record?.totalCalls ?? 0,
        totalDurationSeconds: duration,

        totalDurationMinutes: Number(
          (duration / 60).toFixed(2),
        ),

        inboundCalls:
          record?.inboundCalls ?? 0,

        outboundCalls:
          record?.outboundCalls ?? 0,
      });

      current.setUTCDate(
        current.getUTCDate() + 1,
      );
    }

    return {
      message: 'Usage history retrieved',
      data: history,
      meta: {
        workspaceId,
        fromDate,
        toDate,
        timezone: 'UTC',
      },
    };
  }
}
