FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY src ./src
COPY menu.json ./
USER node
EXPOSE 3000
CMD ["node","src/main.ts"]
