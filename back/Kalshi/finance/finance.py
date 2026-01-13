from flask import Flask, jsonify, request
from flask_cors import CORS
import requests
import json
from typing import List, Dict, Optional
import time
from threading import Thread, Lock
from concurrent.futures import ThreadPoolExecutor, as_completed
import os
import atexit
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
import hashlib
from datetime import datetime

app = Flask(__name__)

# CORS - Allow all origins
CORS(app)

# Cache for Kalshi financials data
financials_cache = {
    'data': [],
    'last_updated': 0,
    'lock': Lock(),
    'is_updating': False,
    'initialized': False
}

CACHE_DURATION = 300  # 5 minutes
background_thread = None
OUTPUT_FILE = "kalshi_financials_data.json"

def create_session():
    """Create optimized session with connection pooling and retries"""
    session = requests.Session()
    
    adapter = HTTPAdapter(
        pool_connections=10,
        pool_maxsize=10,
        max_retries=Retry(
            total=3,
            backoff_factor=2,
            status_forcelist=[429, 500, 502, 503, 504],
            allowed_methods=["GET"]
        )
    )
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    
    session.headers.update({
        'Accept': 'application/json',
        'User-Agent': 'Kalshi-Financials-Server/1.0'
    })
    
    return session


def fetch_event_metadata(session, event_ticker: str, max_retries: int = 3) -> Optional[Dict]:
    """Fetch event metadata including image_url from Kalshi API with retries"""
    url = f"https://api.elections.kalshi.com/trade-api/v2/events/{event_ticker}/metadata"
    
    for attempt in range(max_retries):
        try:
            time.sleep(0.05)
            response = session.get(url, timeout=15)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.Timeout:
            if attempt < max_retries - 1:
                time.sleep(0.5)
                continue
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 404:
                return None
            if attempt < max_retries - 1:
                time.sleep(0.5)
                continue
        except Exception as e:
            if attempt < max_retries - 1:
                time.sleep(0.5)
                continue
    
    return None


def fetch_metadata_batch(session, event_tickers: List[str]) -> Dict[str, str]:
    """Fetch event metadata in parallel for multiple events"""
    image_map = {}
    failed_tickers = []
    
    def fetch_single_metadata(ticker):
        try:
            metadata = fetch_event_metadata(session, ticker, max_retries=3)
            if metadata and metadata.get('image_url'):
                return (ticker, metadata.get('image_url'), False)
            return (ticker, None, False)
        except Exception as e:
            return (ticker, None, True)
    
    with ThreadPoolExecutor(max_workers=20) as executor:
        futures = {executor.submit(fetch_single_metadata, ticker): ticker 
                   for ticker in event_tickers}
        
        completed = 0
        for future in as_completed(futures):
            ticker, image_url, failed = future.result()
            if image_url:
                image_map[ticker] = image_url
            if failed:
                failed_tickers.append(ticker)
            
            completed += 1
            if completed % 50 == 0:
                print(f"[Financials] 📸 Fetched metadata: {completed}/{len(event_tickers)}", flush=True)
    
    if failed_tickers:
        print(f"[Financials] 🔄 Retrying {len(failed_tickers)} failed metadata requests...", flush=True)
        for ticker in failed_tickers:
            time.sleep(0.2)
            try:
                metadata = fetch_event_metadata(session, ticker, max_retries=2)
                if metadata and metadata.get('image_url'):
                    image_map[ticker] = metadata.get('image_url')
            except:
                pass
    
    return image_map


def get_market_image_url(market_ticker: str) -> str:
    """
    Construct market image URL from Kalshi's CloudFront CDN
    Market images follow the pattern: https://d1lvyva3zy5u58.cloudfront.net/market-images/{TICKER}.jpg
    """
    if not market_ticker:
        return ""
    return f"https://d1lvyva3zy5u58.cloudfront.net/market-images/{market_ticker}.jpg"


def generate_kalshi_image(title: str, category: str = "Financials", item_type: str = "event") -> str:
    """Generate a consistent placeholder image URL for Kalshi events and markets"""
    clean_title = title[:50].strip()
    
    # Financials-specific color
    color = "10B981"  # Green for financials
    
    seed = hashlib.md5(f"{item_type}:{clean_title}".encode()).hexdigest()[:10]
    
    if item_type == "event":
        return f"https://api.dicebear.com/7.x/shapes/svg?seed={seed}&backgroundColor={color}"
    else:
        return f"https://api.dicebear.com/7.x/identicon/svg?seed={seed}&backgroundColor={color}"


def fetch_financials_events_with_markets(session, status: str = "open") -> List[Dict]:
    """
    Fetch events with status='open' and category='Financials' with their nested markets
    NOTE: The API uses case-insensitive matching for "Financials"
    """
    url = "https://api.elections.kalshi.com/trade-api/v2/events"
    all_events = []
    cursor = None
    page_count = 0
    
    max_limit = 200
    retry_count = 0
    max_retries = 3
    
    try:
        while True:
            params = {
                "limit": max_limit,
                "status": status,
                "with_nested_markets": "true"
            }
            if cursor:
                params["cursor"] = cursor
            
            try:
                if page_count > 0:
                    time.sleep(1)
                
                response = session.get(url, params=params, timeout=60)
                response.raise_for_status()
                data = response.json()
                
                events = data.get("events", [])
                
                # Filter for Financials category (case-insensitive)
                financials_events = [
                    event for event in events 
                    if event.get('category', '').lower() == 'financials'
                ]
                
                all_events.extend(financials_events)
                page_count += 1
                
                print(f"[Financials] 📄 Page {page_count}: {len(financials_events)} financials events ({len(all_events)} total)", flush=True)
                
                cursor = data.get("cursor", "")
                if not cursor:
                    break
                
                retry_count = 0
                
            except requests.exceptions.Timeout:
                print(f"[Financials] ⏳ Timeout, waiting 5s before retry...", flush=True)
                time.sleep(5)
                continue
                
            except requests.exceptions.HTTPError as e:
                if e.response.status_code == 429:
                    retry_count += 1
                    if retry_count > max_retries:
                        print(f"[Financials] ⛔ Max retries reached", flush=True)
                        break
                    wait_time = (2 ** retry_count) * 5
                    print(f"[Financials] ⏳ Rate limited, waiting {wait_time}s...", flush=True)
                    time.sleep(wait_time)
                    continue
                else:
                    print(f"[Financials] ❌ HTTP {e.response.status_code} error", flush=True)
                    raise
            
            except requests.exceptions.RetryError as e:
                print(f"[Financials] ⛔ Retry error: {e}", flush=True)
                break
            
    except Exception as e:
        print(f"[Financials] ❌ Error: {e}", flush=True)
    
    print(f"[Financials] ✓ Fetched {len(all_events):,} financials events", flush=True)
    return all_events


def filter_and_rank_financials_events(session, events: List[Dict], top_n: int = 500) -> List[Dict]:
    """
    Filter financials events to only include those with ACTIVE markets,
    calculate trending scores based on volume and activity,
    and return top N trending events sorted by score
    """
    print("[Financials] 🔍 Filtering financials events with ACTIVE markets...", flush=True)
    
    # First pass: filter events with active markets and calculate metrics
    events_with_metrics = []
    
    for event in events:
        markets = event.get('markets', [])
        active_markets = [m for m in markets if m.get('status') == 'active']
        
        if not active_markets:
            continue
        
        # Calculate aggregate metrics
        total_volume = sum(m.get('volume', 0) or 0 for m in active_markets)
        total_volume_24h = sum(m.get('volume_24h', 0) or 0 for m in active_markets)
        total_open_interest = sum(m.get('open_interest', 0) or 0 for m in active_markets)
        total_liquidity = sum(m.get('liquidity', 0) or 0 for m in active_markets)
        
        # Calculate trending score (prioritize 24h volume)
        trending_score = (
            total_volume_24h * 2.0 +      # Recent activity (most important)
            total_volume * 0.5 +           # Historical activity
            total_open_interest * 0.3 +    # Market commitment
            total_liquidity * 0.2          # Current liquidity
        )
        
        events_with_metrics.append({
            'event': event,
            'active_markets': active_markets,
            'total_volume': total_volume,
            'total_volume_24h': total_volume_24h,
            'total_open_interest': total_open_interest,
            'total_liquidity': total_liquidity,
            'trending_score': trending_score
        })
    
    print(f"[Financials] ✓ Found {len(events_with_metrics):,} financials events with active markets", flush=True)
    
    # Sort by trending score (descending)
    events_with_metrics.sort(key=lambda x: x['trending_score'], reverse=True)
    
    # Take top N
    top_events = events_with_metrics[:top_n]
    
    print(f"[Financials] ✓ Selected top {len(top_events)} trending financials events", flush=True)
    
    # Extract event tickers for metadata
    event_tickers = [item['event'].get('event_ticker') for item in top_events]
    
    # Fetch metadata in parallel
    print(f"[Financials] 🚀 Fetching metadata for {len(event_tickers):,} events...", flush=True)
    start_time = time.time()
    image_map = fetch_metadata_batch(session, event_tickers)
    elapsed = time.time() - start_time
    print(f"[Financials] 📸 Fetched {len(image_map):,} images in {elapsed:.1f}s", flush=True)
    
    # Build final structure with images
    print(f"[Financials] 🎨 Building final structure with images...", flush=True)
    financials_events = []
    
    for rank, item in enumerate(top_events, 1):
        event = item['event']
        active_markets = item['active_markets']
        
        title = event.get('title', '')
        event_ticker = event.get('event_ticker')
        
        # Get real image or placeholder for event
        event_image = image_map.get(event_ticker)
        if not event_image:
            event_image = generate_kalshi_image(title, "Financials", "event")
        
        # Add market images using Kalshi's CloudFront CDN
        enhanced_markets = []
        for market in active_markets:
            market_ticker = market.get('ticker', '')
            
            # Try to use real market image from Kalshi CDN
            market_image = get_market_image_url(market_ticker)
            
            # Fallback to generated image if ticker is missing
            if not market_ticker:
                market_title = market.get('subtitle', market.get('title', ''))
                market_image = generate_kalshi_image(market_title, "Financials", "market")
            
            market_with_image = {**market, 'market_image': market_image}
            enhanced_markets.append(market_with_image)
        
        # Sort markets by volume within each event
        enhanced_markets.sort(key=lambda m: m.get('volume', 0), reverse=True)
        
        financials_event = {
            'source': 'kalshi',
            'category': 'Financials',
            'trending_rank': rank,
            'trending_score': item['trending_score'],
            'event_ticker': event_ticker,
            'title': title,
            'event_title': title,
            'event_image': event_image,
            'event_slug': event_ticker,
            'series_ticker': event.get('series_ticker'),
            'sub_title': event.get('sub_title'),
            'mutually_exclusive': event.get('mutually_exclusive'),
            'strike_date': event.get('strike_date'),
            'strike_period': event.get('strike_period'),
            'status': event.get('status'),
            'market_count': len(enhanced_markets),
            'total_volume': item['total_volume'],
            'total_volume_24h': item['total_volume_24h'],
            'total_open_interest': item['total_open_interest'],
            'total_liquidity': item['total_liquidity'],
            'markets': enhanced_markets
        }
        financials_events.append(financials_event)
    
    print(f"[Financials] ✅ Built {len(financials_events)} financials events with images", flush=True)
    return financials_events


def save_to_json_file(data: List[Dict], filename: str = OUTPUT_FILE):
    """Save financials data to JSON file"""
    try:
        output_data = {
            'last_updated': datetime.utcnow().isoformat() + 'Z',
            'category': 'Financials',
            'total_events': len(data),
            'events': data
        }
        
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(output_data, f, indent=2, ensure_ascii=False)
        
        print(f"[Financials] 💾 Saved {len(data)} financials events to {filename}", flush=True)
    except Exception as e:
        print(f"[Financials] ❌ Failed to save to JSON: {e}", flush=True)


def fetch_financials_data(top_n: int = 500) -> List[Dict]:
    """Fetch and rank financials events from Kalshi"""
    print(f"[PID {os.getpid()}] 💹 Fetching Kalshi financials events (top {top_n})...", flush=True)
    start_time = time.time()
    
    session = create_session()
    
    # Fetch all open financials events with nested markets
    print("[Financials] 📅 Fetching open financials events with nested markets...", flush=True)
    events = fetch_financials_events_with_markets(session, "open")
    
    # Filter to active markets and rank by trending score
    financials_events = filter_and_rank_financials_events(session, events, top_n)
    
    # Save to JSON file
    save_to_json_file(financials_events)
    
    elapsed = time.time() - start_time
    print(f"[Financials] ✅ Complete! {len(financials_events):,} financials events in {elapsed:.1f}s", flush=True)
    
    return financials_events


def update_financials_cache():
    """Update cache without blocking reads"""
    with financials_cache['lock']:
        if financials_cache['is_updating']:
            print(f"[PID {os.getpid()}] ⏭️  Already updating, skipping", flush=True)
            return
        financials_cache['is_updating'] = True
    
    try:
        new_data = fetch_financials_data(top_n=500)
        
        with financials_cache['lock']:
            financials_cache['data'] = new_data
            financials_cache['last_updated'] = time.time()
            financials_cache['is_updating'] = False
            financials_cache['initialized'] = True
            
        print(f"[Financials] ✅ Cache updated: {len(new_data):,} financials events", flush=True)
        
    except Exception as e:
        print(f"[Financials] ❌ Error updating cache: {e}", flush=True)
        import traceback
        traceback.print_exc()
        with financials_cache['lock']:
            financials_cache['is_updating'] = False
            financials_cache['initialized'] = True


def background_updater():
    """Background thread for cache updates"""
    print(f"[Financials] 🔄 Background updater started", flush=True)
    while True:
        time.sleep(CACHE_DURATION)
        print(f"[Financials] 🔄 Background refresh triggered", flush=True)
        update_financials_cache()


def initialize_worker():
    """Initialize worker"""
    global background_thread
    
    print(f"\n{'='*60}", flush=True)
    print(f"💹 KALSHI FINANCIALS SERVER INITIALIZING (PID: {os.getpid()})", flush=True)
    print(f"{'='*60}", flush=True)
    
    init_thread = Thread(target=_async_initialize, daemon=False, name=f"init-{os.getpid()}")
    init_thread.start()


def _async_initialize():
    """Async initialization"""
    global background_thread
    
    try:
        update_financials_cache()
        
        background_thread = Thread(target=background_updater, daemon=True, name=f"updater-{os.getpid()}")
        background_thread.start()
        
        with financials_cache['lock']:
            cache_size = len(financials_cache['data'])
        
        print(f"✅ Financials worker ready with {cache_size:,} events", flush=True)
        print(f"{'='*60}\n", flush=True)
        
    except Exception as e:
        print(f"❌ Financials worker initialization failed: {e}", flush=True)
        import traceback
        traceback.print_exc()


def get_cached_data() -> List[Dict]:
    """Get data from cache"""
    current_time = time.time()
    
    should_update = False
    with financials_cache['lock']:
        if (current_time - financials_cache['last_updated'] > CACHE_DURATION and 
            not financials_cache['is_updating']):
            should_update = True
    
    if should_update:
        thread = Thread(target=update_financials_cache, daemon=True)
        thread.start()
    
    with financials_cache['lock']:
        return financials_cache['data'].copy()


# =============================================================================
# API ENDPOINTS
# =============================================================================

@app.route('/api/kalshi/financials', methods=['GET', 'OPTIONS'])
def get_financials_events():
    """Get Kalshi financials events"""
    if request.method == 'OPTIONS':
        return '', 204
    
    limit = int(request.args.get('limit', 500))
    
    with financials_cache['lock']:
        initialized = financials_cache['initialized']
        is_updating = financials_cache['is_updating']
    
    if not initialized:
        return jsonify({
            'success': True,
            'data': [],
            'message': 'Loading Kalshi financials data, please try again in a moment...',
            'initializing': True,
            'is_updating': is_updating
        }), 200
    
    events = get_cached_data()
    limited_events = events[:limit]
    
    return jsonify({
        'success': True,
        'data': limited_events,
        'total': len(limited_events),
        'category': 'Financials',
        'source': 'kalshi',
        'type': 'financials'
    })


@app.route('/api/kalshi/financials/paginated', methods=['GET', 'OPTIONS'])
def get_paginated_financials():
    """Get paginated financials events"""
    if request.method == 'OPTIONS':
        return '', 204
    
    offset = int(request.args.get('offset', 0))
    limit = int(request.args.get('limit', 20))
    
    with financials_cache['lock']:
        initialized = financials_cache['initialized']
        is_updating = financials_cache['is_updating']
    
    if not initialized:
        return jsonify({
            'success': True,
            'data': [],
            'has_more': True,
            'message': 'Loading financials data...',
            'initializing': True
        }), 200
    
    all_events = get_cached_data()
    paginated_events = all_events[offset:offset + limit]
    has_more = offset + limit < len(all_events)
    
    return jsonify({
        'success': True,
        'data': paginated_events,
        'offset': offset,
        'limit': limit,
        'total': len(all_events),
        'has_more': has_more,
        'category': 'Financials',
        'source': 'kalshi',
        'type': 'financials'
    })


@app.route('/api/kalshi/financials/search', methods=['GET', 'OPTIONS'])
def search_financials():
    """Search within financials events"""
    if request.method == 'OPTIONS':
        return '', 204
    
    query = request.args.get('q', '').strip().lower()
    limit = int(request.args.get('limit', 10))
    
    if not query:
        return jsonify({'success': True, 'data': [], 'message': 'No query provided'})
    
    with financials_cache['lock']:
        initialized = financials_cache['initialized']
    
    if not initialized:
        return jsonify({
            'success': True,
            'data': [],
            'message': 'Loading financials data...',
            'initializing': True
        }), 200
    
    all_events = get_cached_data()
    matching_events = []
    
    for event in all_events:
        title = event.get('title', '').lower()
        
        if query in title:
            matching_events.append(event)
            continue
        
        for market in event.get('markets', []):
            subtitle = market.get('subtitle', '').lower()
            if query in subtitle:
                matching_events.append(event)
                break
    
    limited_results = matching_events[:limit]
    
    return jsonify({
        'success': True,
        'data': limited_results,
        'total': len(limited_results),
        'query': query,
        'category': 'Financials',
        'source': 'kalshi',
        'type': 'financials'
    })


@app.route('/api/kalshi/financials/refresh', methods=['POST'])
def refresh_cache():
    """Manual cache refresh"""
    thread = Thread(target=update_financials_cache, daemon=True)
    thread.start()
    
    return jsonify({'success': True, 'message': 'Financials cache refresh initiated'})


@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check"""
    with financials_cache['lock']:
        cache_age = time.time() - financials_cache['last_updated']
        is_updating = financials_cache['is_updating']
        initialized = financials_cache['initialized']
        cache_size = len(financials_cache['data'])
    
    is_alive = background_thread is not None and background_thread.is_alive()
    
    # Check if JSON file exists
    json_file_exists = os.path.exists(OUTPUT_FILE)
    json_file_size = os.path.getsize(OUTPUT_FILE) if json_file_exists else 0
    
    return jsonify({
        'success': True,
        'status': 'healthy' if initialized else 'initializing',
        'initialized': initialized,
        'cache_size': cache_size,
        'cache_age_seconds': cache_age,
        'is_updating': is_updating,
        'background_thread_alive': is_alive,
        'worker_pid': os.getpid(),
        'json_file_exists': json_file_exists,
        'json_file_size_bytes': json_file_size,
        'category': 'Financials',
        'source': 'kalshi',
        'type': 'financials'
    })


# Gunicorn hooks
def post_worker_init(worker):
    """Called by Gunicorn after worker initialization"""
    initialize_worker()


# Cleanup
def cleanup():
    """Cleanup on shutdown"""
    print(f"\n{'='*60}", flush=True)
    print(f"👋 Financials worker {os.getpid()} shutting down", flush=True)
    print(f"{'='*60}\n", flush=True)

atexit.register(cleanup)


if __name__ == '__main__':
    print("\n" + "=" * 60)
    print("💹 KALSHI FINANCIALS SERVER - DEVELOPMENT MODE")
    print("   CORS DISABLED - Allows all origins")
    print("   Category Filter: Financials")
    print("   Use Gunicorn for production:")
    print("   gunicorn -c gunicorn_config.py financials:app")
    print("=" * 60 + "\n")
    
    initialize_worker()
    time.sleep(2)
    
    print("\n✅ Financials server starting on port 8312...\n")
    app.run(host='0.0.0.0', port=8312, debug=True, use_reloader=False)