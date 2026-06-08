# ============================================================
# Stage 1: Build
# ============================================================
FROM node:24-slim AS build

WORKDIR /app

# 依存関係の定義ファイルだけを先にコピーしてキャッシュを活用
COPY package.json package-lock.json ./
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN npm ci

# ソースコードをコピーしてビルド
COPY index.html           ./
COPY tsconfig.json        ./
COPY tsconfig.app.json    ./
COPY tsconfig.node.json   ./
COPY vite.config.ts       ./
COPY public/              ./public/
COPY src/                 ./src/

RUN npm run build

# ============================================================
# Stage 2: Production (静的ファイル配信)
# ============================================================
FROM nginx:1.27-alpine AS production

# Nginx のデフォルト設定を SPA 用にカスタマイズ
COPY --from=build /app/dist /usr/share/nginx/html

# SPA のクライアントサイドルーティング対応
# (存在しないパスへのリクエストを index.html にフォールバック)
RUN cat <<'EOF' > /etc/nginx/conf.d/default.conf
server {
    listen       80;
    server_name  localhost;
    root         /usr/share/nginx/html;
    index        index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # 静的アセットのキャッシュ設定
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
