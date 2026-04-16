FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# Seed products then start server
CMD ["sh", "-c", "node src/scripts/seed.js && node server.js"]

EXPOSE 3000
