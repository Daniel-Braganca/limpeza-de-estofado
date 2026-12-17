import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.users.findByEmail(dto.email);
    if (!user || !user.active) throw new UnauthorizedException('E-mail ou senha inválidos.');
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('E-mail ou senha inválidos.');

    await this.users.updateLastLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.email, user.role);
    return { user: this.users.sanitize(user), ...tokens };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET') || this.refreshSecretFallback(),
      });
      const user = await this.users.findById(payload.sub);
      if (!user || !user.active) throw new UnauthorizedException('Sessão inválida.');
      const tokens = await this.issueTokens(user.id, user.email, user.role);
      return { user: this.users.sanitize(user), ...tokens };
    } catch {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    }
  }

  async me(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException();
    return this.users.sanitize(user);
  }

  private refreshSecretFallback() {
    return (this.config.get<string>('JWT_SECRET') || 'dev-secret-change-me') + '_refresh';
  }

  private async issueTokens(sub: string, email: string, role: string) {
    const payload = { sub, email, role };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get<string>('JWT_SECRET') || 'dev-secret-change-me',
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN') || '15m',
    });
    const refreshToken = await this.jwt.signAsync(payload, {
      secret: this.config.get<string>('JWT_REFRESH_SECRET') || this.refreshSecretFallback(),
      expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d',
    });
    return { accessToken, refreshToken };
  }
}