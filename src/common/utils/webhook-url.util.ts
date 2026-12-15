
import {
  BadRequestException,
} from '@nestjs/common';

export function validateWebhookUrl(
  value: string,
): string {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException(
      'Invalid webhook URL',
    );
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new BadRequestException(
      'Webhook URL must use HTTP or HTTPS',
    );
  }

  if (url.username || url.password || url.hash) {
    throw new BadRequestException(
      'Invalid webhook URL',
    );
  }

  return url.href;
}
