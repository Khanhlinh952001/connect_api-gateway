// event-bus.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';

@Injectable()
export class EventBusService implements OnModuleInit {
  private client: ClientProxy;

  onModuleInit() {
    // 👉 MVP: Redis
    this.client = ClientProxyFactory.create({
      transport: Transport.REDIS,
      options: {
        host: 'localhost',
        port: 6379,
      },
    });

    // 👉 sau này chỉ cần đổi sang Kafka
    // this.client = ClientProxyFactory.create({
    //   transport: Transport.KAFKA,
    //   options: {
    //     client: { brokers: ['kafka:9092'] },
    //     consumer: { groupId: 'my-service' },
    //   },
    // });
  }

  emit(pattern: string, data: any) {
    return this.client.emit(pattern, data); // fire-and-forget
  }

  send(pattern: string, data: any) {
    return this.client.send(pattern, data); // request-response
  }
}
