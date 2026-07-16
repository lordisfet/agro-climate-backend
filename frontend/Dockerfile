FROM node:26
WORKDIR /app

RUN npm config set registry https://registry.npmjs.org/ && \
    npm config set fetch-retries 5 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retry-maxtimeout 120000 && \
    npm install -g @angular/cli@latest

EXPOSE 4200

# ВРЕМЕННАЯ КОМАНДА: просто бесконечно ждем, чтобы контейнер не выключался
CMD ["tail", "-f", "/dev/null"]
# CMD ["npm", "start"]