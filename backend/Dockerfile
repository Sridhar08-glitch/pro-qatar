# ---- build stage ----
FROM python:3.11-slim AS builder

WORKDIR /app

# Install OS-level build deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip \
    && pip install --prefix=/install --no-cache-dir -r requirements.txt

# ---- runtime stage ----
FROM python:3.11-slim

WORKDIR /app

# Runtime OS deps only
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Copy installed packages from builder
COPY --from=builder /install /usr/local

# Copy application source
COPY . .

# Non-root user
RUN useradd --no-create-home --shell /bin/false appuser \
    && mkdir -p /app/staticfiles /app/private_media \
    && chown -R appuser:appuser /app

# Environment variables (overridden at runtime)
ENV DATABASE_URL=""
ENV DJANGO_SECRET_KEY=""
ENV PRIVATE_STORAGE_ROOT="/app/private_media"
ENV ALLOWED_HOSTS="*"
ENV CORS_ORIGINS=""
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

EXPOSE 8000

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh && chown appuser:appuser /entrypoint.sh

USER appuser

ENTRYPOINT ["/entrypoint.sh"]
