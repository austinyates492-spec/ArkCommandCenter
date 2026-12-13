FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG VITE_API_URL=https://api.arktribehq.com
ENV VITE_API_URL=$VITE_API_URL
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 API_ORIGIN=https://api.arktribehq.com
COPY --from=build /app/dist ./dist
COPY web-server.js ./web-server.js
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","web-server.js"]
