FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN mkdir -p models
EXPOSE 8012
CMD ["uvicorn", "risk_model_service:app", "--host", "0.0.0.0", "--port", "8012"]
