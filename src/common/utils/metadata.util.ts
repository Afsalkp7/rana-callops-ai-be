
import {
  BadRequestException,
} from '@nestjs/common';

export function validateMetadata(
  metadata?: Record<string, unknown>,
): void {
  if (metadata === undefined) {
    return;
  }

  if (
    Buffer.byteLength(
      JSON.stringify(metadata),
      'utf8',
    ) > 16384
  ) {
    throw new BadRequestException(
      'Metadata cannot exceed 16 KB',
    );
  }

  function inspect(
    value: unknown,
    depth: number,
  ): void {
    if (depth > 5) {
      throw new BadRequestException(
        'Metadata nesting limit exceeded',
      );
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        inspect(item, depth + 1);
      }

      return;
    }

    if (
      value !== null &&
      typeof value === 'object'
    ) {
      for (const [key, item] of Object.entries(value)) {
        if (
          key.startsWith('$') ||
          key.includes('.') ||
          ['__proto__', 'constructor', 'prototype']
            .includes(key)
        ) {
          throw new BadRequestException(
            'Invalid metadata key',
          );
        }

        inspect(item, depth + 1);
      }
    }
  }

  inspect(metadata, 0);
}
