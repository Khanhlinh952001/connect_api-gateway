import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;

  // Khởi tạo kết nối Redis khi module khởi động
  onModuleInit() {
    this.client = new Redis({
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      lazyConnect: false,
      enableAutoPipelining: true,
    });
  }

  // Đóng kết nối Redis khi ứng dụng tắt
  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }

  // Lấy giá trị chuỗi từ Redis theo key
  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  // Đặt giá trị chuỗi vào Redis, có thể kèm TTL (giây)
  async set(key: string, value: string, ttlSeconds?: number): Promise<'OK'> {
    if (ttlSeconds && ttlSeconds > 0) {
      return this.client.set(key, value, 'EX', ttlSeconds);
    }
    return this.client.set(key, value);
  }

  // Xóa một key
  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  // Lấy JSON: parse chuỗi JSON từ Redis thành object
  async getJson<T = unknown>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  // Lưu JSON: stringify object và lưu vào Redis
  async setJson(
    key: string,
    value: unknown,
    ttlSeconds?: number,
  ): Promise<'OK'> {
    return this.set(key, JSON.stringify(value), ttlSeconds);
  }

  // Set helpers for token whitelists
  // Thêm phần tử vào tập (dùng whitelist refresh token)
  async addToSet(key: string, member: string): Promise<number> {
    return this.client.sadd(key, member);
  }

  // Kiểm tra phần tử có thuộc tập không
  async isMemberOfSet(key: string, member: string): Promise<boolean> {
    const result = await this.client.sismember(key, member);
    return result === 1;
  }

  // Xóa phần tử khỏi tập
  async removeFromSet(key: string, member: string): Promise<number> {
    return this.client.srem(key, member);
  }

  // Lấy toàn bộ phần tử trong tập
  async getSetMembers(key: string): Promise<string[]> {
    return this.client.smembers(key);
  }

  // Xóa key (alias thuận tiện)
  async deleteKey(key: string): Promise<number> {
    return this.client.del(key);
  }
}
