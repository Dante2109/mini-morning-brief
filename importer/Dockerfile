FROM python:3.12-slim

WORKDIR /app

COPY importer/requirements.txt /app/importer/requirements.txt
RUN pip install --no-cache-dir -r /app/importer/requirements.txt

COPY db /app/db
COPY importer /app/importer
COPY data /app/data

ENV PYTHONUNBUFFERED=1
ENV CSV_PATH=/app/data/sample_data.csv

CMD ["sh", "-c", "python /app/db/migrate.py && python /app/importer/import_data.py --seed-watchlist"]
