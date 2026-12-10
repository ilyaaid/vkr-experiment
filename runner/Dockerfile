FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /runner
COPY package*.json ./
RUN npm ci
COPY run.js analyze.js ./
CMD ["node", "run.js"]
