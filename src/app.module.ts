import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './config/data/prisma.service';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { AuthModule } from './auth/auth.module';
import { EventBusService } from './events/event-bus.service';
@Module({
  controllers: [AppController],
  exports: [EventBusService],
  providers: [AppService, PrismaService, EventBusService],
  imports: [
    ClientsModule.register([
      {
        name: 'AUTH_SERVICE',
        transport: Transport.REDIS,
        options: {
          host: 'localhost',
          port: 6379,
        },
      },
    ]),
    AuthModule,
  ],
})
export class AppModule {}
