import {
  PlatformRole,
} from '../../users/enums/platform-role.enum.js';

export interface JwtPayload {
  sub: string;
  platformRole: PlatformRole;

  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}