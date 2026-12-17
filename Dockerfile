# syntax=docker/dockerfile:1

FROM node:22-alpine AS js-builder
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /workspace
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* theme.config.ts ./
COPY web/package.json ./web/
COPY sdk/web/package.json ./sdk/web/
COPY sdk/ui/package.json ./sdk/ui/
COPY modules/docs/web/package.json ./modules/docs/web/
RUN pnpm install --frozen-lockfile || pnpm install
COPY web ./web
COPY sdk ./sdk
COPY modules ./modules
RUN pnpm -r --if-present build

FROM golang:1.26-alpine AS go-builder
WORKDIR /workspace
COPY go.work ./
COPY sdk/go/go.mod sdk/go/go.sum ./sdk/go/
COPY host/go.mod host/go.sum ./host/
COPY modules/docs/go.mod modules/docs/go.sum ./modules/docs/
COPY tools/pluginctl/go.mod tools/pluginctl/go.sum ./tools/pluginctl/
COPY . .
COPY --from=js-builder /workspace/host/web/dist ./host/web/dist
COPY --from=js-builder /workspace/modules/docs/web/dist ./modules/docs/web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /out/host ./host/cmd/host && \
    CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /out/modules/docs ./modules/docs/cmd/docs

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /opt/platform
COPY --from=go-builder /out /opt/platform/current
ENV BIND_ADDR=0.0.0.0:8080
ENV MODULES_DIR=/opt/platform/current/modules
ENV DEV_MODE=false
EXPOSE 8080
CMD ["/opt/platform/current/host"]
