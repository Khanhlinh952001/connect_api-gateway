import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  LoginAuthDto,
  RegisterAuthDto,
  ForgotPasswordDto,
  ChangePasswordDto,
  ResetPasswordDto,
} from './dto/create-auth.dto';
import { PrismaService } from 'src/config/data/prisma.service';
import { EventBusService } from 'src/events/event-bus.service';
import { AuthEvents } from 'src/events/auth.events';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RedisService } from 'src/config/cache/redis.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBusService: EventBusService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) {}

  // TTL access token (mặc định 1 giờ)
  private getAccessTokenTtlSeconds(): number {
    // JwtModule configured expiresIn: '1h'
    return 60 * 60; // 1 hour
  }

  // TTL refresh token (mặc định 7 ngày, có thể đổi bằng REFRESH_TOKEN_DAYS)
  private getRefreshTokenTtlSeconds(): number {
    const defaultDays = 7;
    const envDays = Number(process.env.REFRESH_TOKEN_DAYS || defaultDays);
    return envDays * 24 * 60 * 60;
  }

  // Phát hành accessToken + refreshToken và whitelist refreshToken trong Redis
  private async issueTokens(user: { id: number; email: string }) {
    const accessToken = this.jwtService.sign(
      { sub: user.id, email: user.email },
      {
        expiresIn: `${this.getAccessTokenTtlSeconds()}s`,
      },
    );
    const refreshToken = this.jwtService.sign(
      { sub: user.id, email: user.email, type: 'refresh' },
      { expiresIn: `${this.getRefreshTokenTtlSeconds()}s` },
    );
    await this.whitelistRefreshToken(user.id, refreshToken);
    return { accessToken, refreshToken };
  }

  // Key Redis lưu danh sách refresh token của user
  private refreshSetKey(userId: number) {
    return `user:${userId}:refresh_tokens`;
  }

  // Thêm refresh token hợp lệ vào whitelist
  private async whitelistRefreshToken(userId: number, token: string) {
    await this.redis.addToSet(this.refreshSetKey(userId), token);
  }

  // Kiểm tra refresh token còn trong whitelist
  private async isRefreshTokenValid(userId: number, token: string) {
    return this.redis.isMemberOfSet(this.refreshSetKey(userId), token);
  }

  // Thu hồi (revoke) một refresh token
  private async revokeRefreshToken(userId: number, token: string) {
    await this.redis.removeFromSet(this.refreshSetKey(userId), token);
  }

  // Thu hồi toàn bộ refresh token của user (dùng khi đổi mật khẩu)
  private async revokeAllRefreshTokens(userId: number) {
    const key = this.refreshSetKey(userId);
    const members = await this.redis.getSetMembers(key);
    if (members.length > 0) {
      await this.redis.deleteKey(key);
    }
  }

  // login with email and password
  async login(loginAuthDto: LoginAuthDto) {
    const cacheKey = `user:email:${loginAuthDto.email}`;
    let user = await this.redis.getJson<any>(cacheKey);

    if (!user) {
      user = await this.prisma.user.findUnique({
        where: {
          email: loginAuthDto.email,
        },
        select: {
          id: true,
          email: true,
          name: true,
          password: true,
        },
      });
      if (user) {
        await this.redis.setJson(cacheKey, user, 300);
      }
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const isPasswordValid = await bcrypt.compare(
      loginAuthDto.password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const { accessToken, refreshToken } = await this.issueTokens({
      id: user.id,
      email: user.email,
    });
    this.eventBusService.emit(AuthEvents.LOGIN_SUCCESS, loginAuthDto);
    return { accessToken, refreshToken };
  }

  // register with email and password
  async register(registerAuthDto: RegisterAuthDto) {
    const hashedPassword = await bcrypt.hash(registerAuthDto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        name: registerAuthDto.name,
        email: registerAuthDto.email,
        password: hashedPassword,
        language: registerAuthDto.language,
      },
      select: {
        id: true,
        email: true,
        language: true,
      },
    });

    await this.prisma.userProfile.create({
      data: {
        user_id: user.id,
        name: registerAuthDto.name,
        name_en: registerAuthDto.name_en,
        phone: registerAuthDto.phone,
      },
    });
    this.eventBusService.emit(AuthEvents.REGISTERED, registerAuthDto);
    const { accessToken, refreshToken } = await this.issueTokens({
      id: user.id,
      email: user.email,
    });
    return {
      id: user.id,
      email: user.email,
      language: user.language,
      accessToken,
      refreshToken,
    };
  }

  // refresh token
  refreshToken(token: string) {
    // Xác thực refresh token và rotate token mới
    try {
      const payload: any = this.jwtService.verify(token);
      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }
      return this.handleRefreshToken(payload.sub, token, payload.email);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private async handleRefreshToken(
    userId: number,
    oldToken: string,
    email: string,
  ) {
    // Chỉ chấp nhận refresh token còn trong whitelist (Redis)
    const isValid = await this.isRefreshTokenValid(userId, oldToken);
    if (!isValid) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    await this.revokeRefreshToken(userId, oldToken);
    const { accessToken, refreshToken } = await this.issueTokens({
      id: userId,
      email,
    });
    return { accessToken, refreshToken };
  }

  // logout
  logout(token: string) {
    // Thu hồi refresh token hiện tại và phát event LOGOUT
    try {
      const payload: any = this.jwtService.verify(token);
      const userId: number = payload.sub;
      return this.revokeRefreshToken(userId, token).then(() => {
        this.eventBusService.emit(AuthEvents.LOGOUT, { userId });
        return { success: true };
      });
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }

  // verify token
  async verifyToken(token: string) {
    // Dùng để kiểm tra access token hợp lệ và trả về thông tin user
    let decoded: any;
    try {
      decoded = this.jwtService.verify(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        name: true,
        language: true,
        profiles: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return { user };
  }

  // reset password
  resetPassword(resetPasswordDto: ResetPasswordDto) {
    // Đặt lại mật khẩu bằng reset token đã được phát từ forgotPassword
    return this.handleResetPassword(
      resetPasswordDto.token,
      resetPasswordDto.newPassword,
    );
  }

  private resetKey(token: string) {
    // Key Redis để map reset token -> userId, TTL 15 phút
    return `password_reset:${token}`;
  }

  private async handleResetPassword(token: string, newPassword: string) {
    const key = this.resetKey(token);
    const userId = await this.redis.get(key);
    if (!userId) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }
    const hashed = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: Number(userId) },
      data: { password: hashed },
    });
    await this.redis.deleteKey(key);
    await this.revokeAllRefreshTokens(Number(userId));
    this.eventBusService.emit(AuthEvents.PASSWORD_CHANGED, {
      userId: Number(userId),
    });
    return { success: true };
  }

  // forgot password
  forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    // Tạo reset token (15 phút) và lưu vào Redis để service khác gửi email/SMS
    return this.handleForgotPassword(forgotPasswordDto.email);
  }

  private async handleForgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });
    if (!user) {
      // Do not reveal existence
      return { success: true };
    }
    const token = this.jwtService.sign(
      { sub: user.id, email: user.email, type: 'password_reset' },
      { expiresIn: '15m' },
    );
    await this.redis.set(this.resetKey(token), String(user.id), 15 * 60);
    // Emit event for email sending by another service
    this.eventBusService.emit(AuthEvents.PASSWORD_CHANGED, {
      userId: user.id,
      action: 'request_reset',
    });
    return { success: true, resetToken: token };
  }

  // change password
  async changePassword(changePasswordDto: ChangePasswordDto) {
    try {
      const { user_id, oldPassword, newPassword } = changePasswordDto;
      const user = await this.prisma.user.findUnique({
        where: { id: user_id },
        select: { id: true, password: true },
      });
      if (!user || !user.password) {
        throw new UnauthorizedException('Invalid user');
      }
      const isOldValid = await bcrypt.compare(oldPassword, user.password);
      if (!isOldValid) {
        throw new UnauthorizedException('Old password incorrect');
      }
      const hashed = await bcrypt.hash(newPassword, 10);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { password: hashed },
      });
      await this.revokeAllRefreshTokens(user.id);
      this.eventBusService.emit(AuthEvents.PASSWORD_CHANGED, {
        userId: user.id,
      });
      return { success: true };
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
