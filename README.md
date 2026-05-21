# FURY Click Hero - Desafio Tecnico

Mini-API em Node.js + TypeScript para receber webhook de violacao de anuncio, validar payload com Zod, enfileirar job BullMQ e processar um takedown simulado via HTTP externo.

## Stack

- Node.js + TypeScript
- Fastify
- Zod
- BullMQ + Redis
- Vitest

## Requisitos locais

- Node.js 20+
- npm
- Docker com Docker Compose
- No Windows, Docker Desktop precisa estar em execucao antes de subir o Redis

## Configuracao

Copie o arquivo de ambiente:

```bash
cp .env.example .env
```

Variaveis principais:

```env
PORT=3000
REDIS_URL=redis://localhost:6379
META_API_URL=https://jsonplaceholder.typicode.com/posts/1
HTTP_TIMEOUT_MS=5000
IDEMPOTENCY_TTL_SECONDS=3600
WORKER_CONCURRENCY=5
```

## Rodando localmente

Instale as dependencias:

```bash
npm install
```

Suba o Redis:

```bash
docker compose up -d redis
```

Em um terminal, rode a API:

```bash
npm run dev
```

Em outro terminal, rode o worker:

```bash
npm run worker
```

## Endpoints

### POST `/webhook/violation`

Payload esperado:

```json
{
  "adId": "ad_123",
  "tenantId": "tenant_abc",
  "violationType": "PROHIBITED_TERM",
  "severity": "HIGH",
  "detectedAt": "2026-05-21T10:00:00.000Z"
}
```

Exemplo:

```bash
curl -X POST http://localhost:3000/webhook/violation \
  -H "Content-Type: application/json" \
  -d '{
    "adId": "ad_123",
    "tenantId": "tenant_abc",
    "violationType": "PROHIBITED_TERM",
    "severity": "HIGH",
    "detectedAt": "2026-05-21T10:00:00.000Z"
  }'
```

Resposta de novo job:

```json
{
  "jobId": "uuid-do-job",
  "deduplicated": false
}
```

Se o mesmo `adId + tenantId` ja estiver em processamento, a API retorna o job existente:

```json
{
  "jobId": "uuid-do-job-existente",
  "deduplicated": true
}
```

Payload invalido retorna `400` com erros detalhados por campo.

### GET `/jobs/:id`

Exemplo:

```bash
curl http://localhost:3000/jobs/uuid-do-job
```

Resposta:

```json
{
  "jobId": "uuid-do-job",
  "status": "completed",
  "attempts": 1,
  "result": {
    "ok": true,
    "statusCode": 200,
    "completedAt": "2026-05-21T10:00:03.000Z"
  },
  "error": null
}
```

## Retry e idempotencia

- O job usa ate 3 tentativas.
- O backoff e exponencial, iniciando em 1 segundo.
- Falhas HTTP `4xx`, `5xx`, timeout ou erro de rede fazem o job falhar e acionar retry automatico.
- A idempotencia usa uma chave Redis baseada em `tenantId + adId`.
- Enquanto ha job nao terminal para esse par, novas chamadas retornam o mesmo `jobId`.
- Quando o job conclui ou esgota as tentativas, a chave de idempotencia e liberada.

## Validacoes

```bash
npm run typecheck
npm test
npm run build
```
