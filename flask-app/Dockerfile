FROM python:3.12-slim

# Set working directory
WORKDIR /app

# Install system dependencies for PyMySQL/cryptography
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY flask-app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy Flask application code
COPY flask-app/ .

# Copy frontend static files
COPY public/ /app/public/

# Expose Flask port
EXPOSE 5000

# Start the Flask application
CMD ["python", "app.py"]
