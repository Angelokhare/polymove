
# ==============================================================================
# FILE: gunicorn.conf.py
# ==============================================================================
import os

bind = f"0.0.0.0:{os.getenv('PORT', '8100')}"
backlog = 2048

# Single worker with threading for optimal performance
workers = 1
worker_class = 'gthread'
threads = 4
worker_connections = 1000
timeout = 180
keepalive = 5
graceful_timeout = 90

max_requests = 1000
max_requests_jitter = 50

accesslog = '-'
errorlog = '-'
loglevel = 'info'
capture_output = True

preload_app = True

def on_starting(server):
    print("="*80)
    print("🚀 UNIFIED POLYMARKET SERVER")
    print(f"   Workers: {workers} | Threads: {threads}")
    print(f"   Port: {os.getenv('PORT', '8100')}")
    print("="*80)

def when_ready(server):
    print("✅ All services initialized")


# ==============================================================================
# FILE: requirements.txt
# ==============================================================================
# Flask==3.0.0
# flask-cors==4.0.0
# requests==2.31.0
# gunicorn==21.2.0