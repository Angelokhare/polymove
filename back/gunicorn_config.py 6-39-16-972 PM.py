# gunicorn_config.py - Optimized configuration
import multiprocessing
import os

# Server socket
bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"
backlog = 2048

# Worker processes
workers = int(os.getenv('GUNICORN_WORKERS', min(4, (multiprocessing.cpu_count() * 2) + 1)))
worker_class = 'sync'
worker_connections = 1000

# CRITICAL: Increased timeout for initial data fetch (parallel fetch ~5-15s)
timeout = 60
keepalive = 5

# Restart workers periodically to prevent memory leaks
max_requests = 1000
max_requests_jitter = 50

# Graceful timeout for shutdown
graceful_timeout = 30

# Logging
accesslog = '-'
errorlog = '-'
loglevel = 'info'
capture_output = True

# CRITICAL: Set to False for background threads to work properly
preload_app = False

def on_starting(server):
    """Called before master process starts"""
    print("="*80)
    print("🚀 GUNICORN STARTING")
    print(f"   Workers: {workers}")
    print(f"   Timeout: {timeout}s")
    print(f"   Port: {os.getenv('PORT', '8000')}")
    print(f"   Preload: {preload_app} (MUST BE FALSE for background threads)")
    print("="*80)

def when_ready(server):
    """Called when server is ready"""
    print("✅ Server ready - workers will initialize on first request")
    print("   First request may take 5-15s while fetching market data")

def worker_int(worker):
    """Called when worker receives SIGINT/SIGTERM"""
    print(f"⚠️  Worker {worker.pid} shutting down gracefully")

def post_worker_init(worker):
    """Called after worker has been forked"""
    print(f"👷 Worker {worker.pid} initialized - ready to handle requests")