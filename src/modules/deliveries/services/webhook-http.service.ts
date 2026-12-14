
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { lookup } from 'node:dns/promises';

import {
  Agent as HttpAgent,
} from 'node:http';

import {
  Agent as HttpsAgent,
} from 'node:https';

import axios from 'axios';
import ipaddr from 'ipaddr.js';

import {
  validateWebhookUrl,
} from '../../../common/utils/webhook-url.util.js';

@Injectable()
export class WebhookHttpService {
  constructor(
    private readonly configService: ConfigService,
  ) {}

  private isPublicAddress(
    address: string,
  ): boolean {
    try {
      const parsed = ipaddr.process(address);

      return parsed.range() === 'unicast';
    } catch {
      return false;
    }
  }

  async post(
    targetUrl: string,
    payload: string,
    headers: Record<string, string>,
    timeoutMs: number,
  ): Promise<number> {
    const url = new URL(
      validateWebhookUrl(targetUrl),
    );

    const localMockAllowed =
      this.configService.get('NODE_ENV') ===
        'development' &&
      this.configService.get(
        'WEBHOOK_ALLOW_LOCAL_MOCK',
      ) === 'true' &&
      url.href ===
        'http://localhost:4000/api/v1/mock-crm/webhook';

    const hostname = url.hostname.replace(
      /^\[|\]$/g,
      '',
    );

    const addresses = localMockAllowed
      ? [{ address: '127.0.0.1', family: 4 }]
      : await lookup(hostname, { all: true });

    if (
      addresses.length === 0 ||
      (
        !localMockAllowed &&
        addresses.some(
          (item) =>
            !this.isPublicAddress(item.address),
        )
      )
    ) {
      throw new Error(
        'Unsafe webhook destination',
      );
    }

    const selected = addresses[0];

    if (!selected) {
      throw new Error(
        'Webhook DNS resolution failed',
      );
    }

    // Pin the validated address to prevent
    // a second DNS lookup during connection.

    const agentOptions = {
      keepAlive: false,

      lookup: (
        _hostname: string,
        options: any,
        callback: any,
      ) => {
        if (options?.all) {
          callback(null, [selected]);
        } else {
          callback(
            null,
            selected.address,
            selected.family,
          );
        }
      },
    };

    const httpAgent = new HttpAgent(
      agentOptions,
    );

    const httpsAgent = new HttpsAgent(
      agentOptions,
    );

    try {
      const response = await axios.post(
        url.href,
        payload,
        {
          headers,
          timeout: timeoutMs,
          signal: AbortSignal.timeout(timeoutMs),

          maxRedirects: 0,
          proxy: false,

          httpAgent,
          httpsAgent,

          maxContentLength: 65536,
          maxBodyLength: 262144,

          validateStatus: () => true,

          transformRequest: [
            (data) => data,
          ],
        },
      );

      return response.status;
    } finally {
      httpAgent.destroy();
      httpsAgent.destroy();
    }
  }
}
