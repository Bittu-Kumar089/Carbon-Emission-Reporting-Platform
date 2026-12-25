FROM node:20-slim

# Only install pandas/numpy in the API container (no Jupyter/matplotlib needed).
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pip python3-venv \
  && rm -rf /var/lib/apt/lists/* \
  && pip3 install --no-cache-dir --break-system-packages "pandas>=2.2.0,<4.0" "numpy>=2.0.0,<3.0"

WORKDIR /app/backend

COPY backend/package*.json ./
RUN npm ci --omit=dev

# Keep same relative path to python-analytics/calculations as local dev
COPY backend/src ./src
COPY python-analytics/calculations /app/python-analytics/calculations
COPY database /app/database

ENV NODE_ENV=production
ENV PORT=5000
ENV PYTHON_BIN=python3

EXPOSE 5000

CMD ["node", "src/server.js"]
