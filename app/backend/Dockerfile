# Production image of the API. Build context: app/ (see app/docker-compose.prod.yml).
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci -w backend --include-workspace-root=false
COPY backend backend
RUN cd backend && npx prisma generate && npm run build
WORKDIR /app/backend
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
# Apply pending database migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
