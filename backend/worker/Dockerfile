FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/api/package.json backend/api/package.json
COPY frontend/package.json frontend/package.json
COPY backend/worker/package.json backend/worker/package.json
COPY backend/packages/contracts/package.json backend/packages/contracts/package.json
COPY backend/packages/database/package.json backend/packages/database/package.json
COPY backend/packages/domain/package.json backend/packages/domain/package.json
COPY backend/packages/integrations/package.json backend/packages/integrations/package.json
RUN npm ci --ignore-scripts

COPY backend/worker backend/worker
COPY backend/packages/contracts backend/packages/contracts
RUN npm run build:worker && npm prune --omit=dev --ignore-scripts

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/worker/package.json ./backend/worker/package.json
COPY --from=build /app/backend/worker/dist ./backend/worker/dist
COPY --from=build /app/backend/packages/contracts/package.json ./backend/packages/contracts/package.json
COPY --from=build /app/backend/packages/contracts/dist ./backend/packages/contracts/dist
USER node
CMD ["node", "backend/worker/dist/index.js"]
