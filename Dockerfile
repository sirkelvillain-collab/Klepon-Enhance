
FROM node:20-bookworm-slim

WORKDIR /app

COPY package*.json ./

RUN echo "===== PACKAGE JSON CHECK =====" && cat package.json

RUN node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('PACKAGE JSON VALID')"

RUN npm install --omit=dev

COPY . .

ENV NODE_ENV=production

EXPOSE 3000

CMD ["npm","start"]
