import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthEventsController } from './consumer.services';
import { PrismaService } from 'src/config/data/prisma.service';
import { EventBusService } from 'src/events/event-bus.service';
import { RedisService } from 'src/config/cache/redis.service';

@Module({
  controllers: [AuthController, AuthEventsController],
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'dev_secret',
      signOptions: { expiresIn: '1h' },
    }),
  ],
  providers: [AuthService, PrismaService, EventBusService, RedisService],
})
export class AuthModule {}
