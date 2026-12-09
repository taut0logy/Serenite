# syntax=docker/dockerfile:1
# docker build -f infra/docker/python.Dockerfile --build-arg SERVICE=diary --build-arg INTERNAL_PORT=4101 .
FROM python:3.13-slim-trixie AS build
COPY --from=ghcr.io/astral-sh/uv:0.11.7 /uv /usr/local/bin/uv
ARG SERVICE
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY src/packages/pykit src/packages/pykit
COPY src/services/${SERVICE} src/services/${SERVICE}
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --package ${SERVICE}

FROM python:3.13-slim-trixie
ARG SERVICE
ARG INTERNAL_PORT
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 INTERNAL_PORT=${INTERNAL_PORT} SERVICE=${SERVICE}
WORKDIR /app
# editable workspace installs: the code and migrations stay at their repo paths
COPY --from=build /app /app
RUN useradd --system app
USER app
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["python", "-c", "import os,urllib.request as u;u.urlopen(f'http://127.0.0.1:{os.environ[\"INTERNAL_PORT\"]}/healthz')"]
CMD ["sh", "-c", "exec python -m ${SERVICE}.main"]
