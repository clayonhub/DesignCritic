FROM node:22-bookworm-slim
WORKDIR /srv
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY . .
ARG API_ORIGIN=http://api:8000
ENV API_ORIGIN=$API_ORIGIN
RUN npm run build
USER node
EXPOSE 3000
CMD ["npm","run","start"]
