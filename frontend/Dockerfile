FROM node:22-alpine AS build
WORKDIR /app

ARG VITE_CLERK_PUBLISHABLE_KEY
ARG VITE_API_BASE_URL
ENV VITE_CLERK_PUBLISHABLE_KEY=$VITE_CLERK_PUBLISHABLE_KEY
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY package.json package-lock.json ./
COPY backend/api/package.json backend/api/package.json
COPY frontend/package.json frontend/package.json
COPY backend/worker/package.json backend/worker/package.json
COPY backend/packages/contracts/package.json backend/packages/contracts/package.json
COPY backend/packages/database/package.json backend/packages/database/package.json
COPY backend/packages/domain/package.json backend/packages/domain/package.json
COPY backend/packages/integrations/package.json backend/packages/integrations/package.json
RUN npm ci --ignore-scripts

COPY frontend frontend
RUN npm run build:frontend

FROM nginx:1.27-alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
