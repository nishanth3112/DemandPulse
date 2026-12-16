# Pipeline image: the demandpulse CLI and its locked dependencies. It holds no data and no
# credentials; mount a folder for outputs (for example `demandpulse demo --out /work/demo`).
# The official python image, pulled from its AWS mirror so a Docker Hub outage or rate limit
# does not break builds.
FROM public.ecr.aws/docker/library/python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13.4 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
# Dependencies first, so editing the source does not reinstall them.
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev

FROM public.ecr.aws/docker/library/python:3.12-slim
# LightGBM needs the OpenMP runtime, which the slim image omits.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app
WORKDIR /app
COPY --from=build --chown=app:app /app /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
ENTRYPOINT ["demandpulse"]
CMD ["--help"]
