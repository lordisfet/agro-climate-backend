FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY public ./public
RUN mkdir /data && chown node /data
USER node
EXPOSE 4310
CMD ["node", "server.mjs"]
