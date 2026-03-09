FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN mkdir -p /chroma_db
EXPOSE 8011
CMD ["uvicorn", "research_service:app", "--host", "0.0.0.0", "--port", "8011"]
