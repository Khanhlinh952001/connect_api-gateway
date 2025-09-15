# Dùng node alpine nhẹ và an toàn
FROM node:20-alpine

# Thư mục làm việc trong container
WORKDIR /usr/src/app

# Copy package.json và yarn.lock để cài package trước (tăng tốc build)
COPY package.json yarn.lock ./

# Cài dependencies
RUN yarn install

# Cài global nodemon để hot reload
RUN yarn global add nodemon

# Copy toàn bộ source code vào container
COPY . .

# Lệnh mặc định khi chạy container là chạy NestJS dev mode với nodemon
CMD ["nodemon", "--watch", "src", "--ext", "ts", "--exec", "yarn start:dev"]

