import { Controller } from '@nestjs/common';
import { EventPattern } from '@nestjs/microservices';
import { AuthEvents } from 'src/events/auth.events';

@Controller()
export class AuthEventsController {
  //sau này phát triển chức năng gửi mail
  @EventPattern(AuthEvents.REGISTERED)
  handleRegisterEvent(data: any) {
    console.log('📩 Nhận event register:', data);
    // Ví dụ: gửi thông báo, lưu audit log, phân tích hành vi...
  }
}
