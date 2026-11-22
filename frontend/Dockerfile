# Jeden Dockerfile, dwa tryby:
#   produkcja (domyślnie): docker compose up --build
#   deweloperski (hot reload): docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# === zależności ===
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# === tryb deweloperski: serwer Vite z hot reload (kod montowany jako wolumen) ===
FROM deps AS dev
COPY . .
EXPOSE 80
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "80"]

# === budowanie wersji produkcyjnej ===
FROM deps AS build
COPY . .
RUN npm run build

# === produkcja: pliki statyczne serwowane przez nginx ===
FROM nginx:1.25-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
